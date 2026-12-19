// Optional household sync via a private GitHub Gist (free, two devices).
// Merge strategy: timestamp-based per record (newer `updatedAt` wins),
// with tombstones so deletions propagate.
import { db, pruneTombstones, sanitizeZoneState } from '../../db/db.js'
import { repairShoppingNames } from '../../db/shoppingRepair.js'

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
      throw new Error(`GitHub ${res.status}${detail ? `: ${detail}` : ''}`)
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

function gatherLocal() {
  return Promise.all([
    db.zones.toArray(),
    db.shelves.toArray(),
    db.catalog.toArray(),
    db.items.toArray(),
    db.shopping.toArray(),
    db.receipts.toArray(),
    db.tombstones.toArray(),
  ]).then(([zones, shelves, catalog, items, shopping, receipts, tombstones]) => ({
    v: 1,
    app: 'pantry',
    at: Date.now(),
    // receipt photos are kept local-only to keep the gist payload small
    data: {
      zones, shelves, catalog, items, shopping,
      receipts: receipts.map(({ image, ...r }) => r),
      tombstones,
    },
  }))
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
  const { token } = settings.sync
  if (!token) throw new Error('Add a GitHub Personal Access Token first (Settings → Household Sync)')

  onStep('pull')
  let remote = null
  let gistId = settings.sync.gistId

  if (gistId) {
    try {
      const gist = await gh(`${API}/gists/${gistId}`, {}, token)
      const file = (Object.values(gist.files) || []).find((f) => f.filename === FILE_NAME) || Object.values(gist.files)[0]
      if (file?.content) remote = JSON.parse(file.content)
      if (remote?.app !== 'pantry') remote = null
    } catch (e) {
      if (/404/.test(String(e.message))) {
        gistId = '' // gist gone — recreate below
      } else throw e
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
    const created = await gh(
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
    gistId = created.id
  } else {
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
  }

  // Apply merged state locally.
  await db.transaction('rw', [db.zones, db.shelves, db.catalog, db.items, db.shopping, db.receipts, db.tombstones], async () => {
    for (const coll of ['zones', 'shelves', 'catalog', 'items', 'shopping']) {
      await db[coll].clear()
      await db[coll].bulkPut(merged.data[coll])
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

  return { gistId, at: Date.now(), counts: merged.data }
}
