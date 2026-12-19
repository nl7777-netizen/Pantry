// Optional household sync via a private GitHub Gist (free, any number of devices).
// Merge strategy: timestamp-based per record (newer `updatedAt` wins),
// with tombstones so deletions propagate.
import { db, pruneTombstones, sanitizeZoneState } from '../../db/db.js'
import { repairShoppingNames } from '../../db/shoppingRepair.js'
import { serializeThumbRows, reviveThumbRows } from '../image.js'

const FILE_NAME = 'pantry-sync.json'
const API = 'https://api.github.com'

async function gh(url, opts = {}, token) {
  // Hard deadline over the WHOLE request (headers and body): without it a
  // blackholed connection — firewall, captive portal, stalled proxy — hangs
  // the sync forever and the button sticks on "Syncing (…)…" (the reported
  // settings bug). AbortController kills the underlying fetch; a bare
  // Promise.race timeout would only stop waiting while the request lingers.
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 25000)
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        ...(opts.headers || {}),
      },
    })
    if (!res.ok) {
      let detail = ''
      try {
        const j = await res.json()
        detail = j.message || ''
      } catch {
        /* ignore */
      }
      const err = new Error(`GitHub ${res.status}${detail ? `: ${detail}` : ''}`)
      // Machine-readable status so callers can map each failure to the exact
      // fix instead of surfacing a bare "GitHub 404: Not Found".
      err.ghStatus = res.status
      err.ghUrl = url
      throw err
    }
    return await res.json()
  } catch (e) {
    if (ctrl.signal.aborted) {
      throw new Error('GitHub did not respond within 25s — check the connection and try again')
    }
    throw e
  } finally {
    clearTimeout(timer)
  }
}

// ─────────────────────────── Token/gist error mapping ───────────────────────────
// GitHub refuses gist operations for tokens that cannot use Gists (classic
// token without the `gist` scope, or any fine-grained token) with bare
// 403/404 bodies that say nothing useful — the reported "Sync failed:
// GitHub 404: Not Found". GitHub's own OpenAPI spec documents 403/404
// responses for POST /gists. These messages turn every failure into the
// exact fix.
const GIST_TOKEN_FIX =
  'Fix: GitHub → Settings → Developer settings → Personal access tokens → ' +
  'Tokens (classic) → Generate new token (classic) → tick the "gist" box only. ' +
  'Fine-grained tokens do not support Gists.'

function isTimeout(e) {
  return /did not respond within/.test(String(e?.message || e))
}

// GET /user answers for any valid classic token (scopes or not) and rejects
// invalid/expired/revoked ones with 401 — a precise, early answer.
function tokenError(e) {
  if (isTimeout(e)) return e
  if (e?.ghStatus === 401)
    return new Error(
      'GitHub rejected this token — it is invalid, expired, or revoked. Generate a new classic token and paste it again. ' +
        GIST_TOKEN_FIX
    )
  return new Error(`GitHub could not verify this token (${e?.message || e}). ${GIST_TOKEN_FIX}`)
}

/**
 * Verify a token before syncing. @returns {Promise<{login: string}>}
 */
export async function verifyToken(rawToken) {
  const token = String(rawToken || '').trim()
  if (!token) throw new Error('Paste your GitHub token first.')
  try {
    const me = await gh(`${API}/user`, {}, token)
    return { login: me.login || '' }
  } catch (e) {
    throw tokenError(e)
  }
}

// Accept a bare gist ID or a full gist URL (users paste both). A malformed ID
// still reaches the API and surfaces as the explicit "cannot see Gist" error —
// never as a silently created duplicate gist.
function normalizeGistId(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s)) {
    return s.split('?')[0].split('#')[0].replace(/\/+$/, '').split('/').pop() || ''
  }
  return s
}

async function gatherLocal() {
  const [zones, shelves, catalog, items, shopping, receipts, tombstones] = await Promise.all([
    db.zones.toArray(),
    db.shelves.toArray(),
    db.catalog.toArray(),
    db.items.toArray(),
    db.shopping.toArray(),
    db.receipts.toArray(),
    db.tombstones.toArray(),
  ])
  return {
    v: 1,
    app: 'pantry',
    at: Date.now(),
    // Thumbs are Blobs locally; JSON.stringify would flatten them to `{}`.
    // Upload data URLs instead (rehydrated on the way back down).
    // receipt photos are kept local-only to keep the gist payload small
    data: {
      zones, shelves,
      catalog: await serializeThumbRows(catalog),
      items: await serializeThumbRows(items),
      shopping,
      receipts: receipts.map(({ image, ...r }) => r),
      tombstones,
    },
  }
}

function mergeCollections(local, remote, coll) {
  const localTomb = new Set(local.tombstones.filter((t) => t.coll === coll).map((t) => t.id))
  const remoteTomb = new Set(remote.tombstones.filter((t) => t.coll === coll).map((t) => t.id))
  const byId = (arr) => {
    const m = new Map()
    for (const r of arr) m.set(r.id, r)
    return m
  }
  const L = byId(local[coll] || [])
  const R = byId(remote[coll] || [])
  const out = []
  const ids = new Set([...L.keys(), ...R.keys()])
  for (const id of ids) {
    const l = L.get(id)
    const r = R.get(id)
    if (l && r) {
      // keep the newer; equal → keep local (deterministic)
      const lt = l.updatedAt || l.createdAt || 0
      const rt = r.updatedAt || r.createdAt || 0
      const winner = rt > lt ? r : l
      out.push(winner)
    } else if (l) {
      if (remoteTomb.has(id)) continue // remote deleted it
      out.push(l)
    } else if (r) {
      if (localTomb.has(id)) continue // local deleted it
      out.push(r)
    }
  }
  return out
}

/**
 * Sync now: pull the household gist, merge, push the merged state back.
 * @returns {Promise<{gistId: string, at: number, counts: object}>}
 */
export async function syncNow(settings, onStep = () => {}) {
  const token = String(settings.sync.token || '').trim()
  if (!token) throw new Error('Add a GitHub Personal Access Token first (Settings → Household Sync)')
  const savedGistId = normalizeGistId(settings.sync.gistId)

  // Verify the token up front so a bad token gets a precise message before any
  // gist call runs (previously a wrong-scope or fine-grained token produced a
  // bare "GitHub 404: Not Found" from the gist endpoints).
  onStep('check')
  let login = ''
  try {
    login = (await gh(`${API}/user`, {}, token)).login || ''
  } catch (e) {
    throw tokenError(e)
  }

  onStep('pull')
  let remote = null
  let gistId = savedGistId

  if (gistId) {
    try {
      const gist = await gh(`${API}/gists/${gistId}`, {}, token)
      const file = (Object.values(gist.files) || []).find((f) => f.filename === FILE_NAME) || Object.values(gist.files)[0]
      if (file?.content) remote = JSON.parse(file.content)
      if (remote?.app !== 'pantry') remote = null
    } catch (e) {
      // Never silently recreate: if this gist is not visible to this token
      // (deleted, another GitHub account, mistyped ID), creating a fresh gist
      // here would leave this device syncing to a *different* gist than the
      // rest of the household — silent data divergence. Fail loudly instead.
      if (e?.ghStatus === 404 || e?.ghStatus === 403) {
        throw new Error(
          `GitHub cannot see Gist "${gistId}" with this token (${e.message}). It may be deleted, belong to a different GitHub account, or the ID may be mistyped — copy the Gist ID exactly from the first device, or clear the Gist ID field to start a new household gist.`
        )
      }
      throw e
    }
  }

  const local = await gatherLocal()
  let merged = local
  if (remote) {
    onStep('merge')
    merged = {
      v: 1,
      app: 'pantry',
      at: Date.now(),
      data: {
        zones: mergeCollections(local.data, remote.data, 'zones'),
        shelves: mergeCollections(local.data, remote.data, 'shelves'),
        catalog: mergeCollections(local.data, remote.data, 'catalog'),
        items: mergeCollections(local.data, remote.data, 'items'),
        shopping: mergeCollections(local.data, remote.data, 'shopping'),
        receipts: mergeCollections(local.data, remote.data, 'receipts'),
        tombstones: [...local.data.tombstones, ...remote.data.tombstones.filter((t) => !local.data.tombstones.some((x) => x.id === t.id && x.coll === t.coll))],
      },
    }
  }
  // The app only has three zones: whatever the gist (or this device) held,
  // drop leftovers and tombstone them so the deletion propagates to other
  // devices instead of resurrecting removed zones on every sync.
  sanitizeZoneState(merged.data)

  // Heal shopping rows with missing/invalid names before they land on this
  // device (or travel back into the gist): one nameless row makes every
  // shopping-list add on every device fail silently — see shoppingRepair.js.
  repairShoppingNames(merged.data.shopping, merged.data.catalog)

  // Keep the gist payload bounded: only push tombstones inside the local prune
  // window (30 days, matching db.pruneTombstones). Rows deleted longer ago are
  // already absent from the pushed state, so their tombstones only add weight —
  // previously the unpruned union grew the gist on every sync forever.
  const tombCutoff = Date.now() - 30 * 86400000
  merged.data.tombstones = merged.data.tombstones.filter((t) => (t.at || 0) > tombCutoff)

  onStep('push')
  if (!gistId) {
    let created
    try {
      created = await gh(
        `${API}/gists`,
        {
          method: 'POST',
          body: JSON.stringify({
            description: 'Home Pantry household sync (private)',
            public: false,
            files: { [FILE_NAME]: { content: JSON.stringify(merged) } },
          }),
        },
        token
      )
    } catch (e) {
      if (isTimeout(e)) throw e
      if (e?.ghStatus === 401) throw tokenError(e)
      if (e?.ghStatus === 403 || e?.ghStatus === 404)
        throw new Error(
          `GitHub refused to create the household gist (${e.message}). This token cannot use Gists. ${GIST_TOKEN_FIX}`
        )
      throw e
    }
    gistId = created.id
  } else {
    try {
      await gh(
        `${API}/gists/${gistId}`,
        {
          // GitHub docs specify PATCH for updating a gist; POST is not a
          // documented update verb on this route.
          method: 'PATCH',
          body: JSON.stringify({
            files: { [FILE_NAME]: { content: JSON.stringify(merged) } },
          }),
        },
        token
      )
    } catch (e) {
      if (isTimeout(e)) throw e
      if (e?.ghStatus === 401) throw tokenError(e)
      if (e?.ghStatus === 403 || e?.ghStatus === 404)
        throw new Error(
          `The household Gist "${gistId}" could not be updated (${e.message}) — it may have been deleted, or this token lost access to it. If it was deleted on purpose, clear the Gist ID field and sync to create a new one. ${GIST_TOKEN_FIX}`
        )
      throw e
    }
  }

  // Apply merged state locally.
  await db.transaction('rw', [db.zones, db.shelves, db.catalog, db.items, db.shopping, db.receipts, db.tombstones], async () => {
    for (const coll of ['zones', 'shelves', 'catalog', 'items', 'shopping']) {
      // Rehydrate thumbs (data URLs in the gist → Blobs for IndexedDB);
      // anything malformed becomes null so the UI falls back to the icon.
      const rows =
        coll === 'catalog' || coll === 'items' ? reviveThumbRows(merged.data[coll]) : merged.data[coll]
      await db[coll].clear()
      await db[coll].bulkPut(rows)
    }
    // Receipt photos live only on the device that captured them: gatherLocal()
    // strips `image` to keep the gist payload small, and remote receipts never
    // carried one. Re-attach local photos before replacing the rows — otherwise
    // every single sync would wipe every receipt photo on this device.
    const photos = new Map((await db.receipts.toArray()).map((r) => [r.id, r.image]))
    await db.receipts.clear()
    await db.receipts.bulkPut(merged.data.receipts.map((r) => ({ ...r, image: photos.get(r.id) || '' })))
    await db.tombstones.clear()
    await db.tombstones.bulkPut(merged.data.tombstones)
    await pruneTombstones()
  })

  return { gistId, at: Date.now(), counts: merged.data, login }
}
