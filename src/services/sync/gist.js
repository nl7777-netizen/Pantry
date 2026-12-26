// Optional household sync via a private GitHub Gist (free, any number of devices).
// Merge strategy: timestamp-based per record (newer `updatedAt` wins),
// with tombstones so deletions propagate.
//
// GitHub's REST API truncates gist file `content` at exactly 921,600 bytes
// (900 KiB) and sets `truncated: true` — verified empirically against a
// public gist with a 3.3 MB file (content cut mid-line at exactly that
// length). The full content is only reachable via `file.raw_url`, but
// gist.githubusercontent.com refuses the browser's CORS preflight when the
// request carries an Authorization header (OPTIONS → 403, no
// Access-Control-Allow-Headers), so a PRIVATE gist can only be read through
// api.github.com. A payload over the cap was therefore unreadable by every
// device — JSON.parse on truncated JSON threw on each pull, and because
// syncNow pulls before pushing, sync silently failed forever on all devices
// (the reported cross-device sync bug; photo-heavy households hit it once
// synced item/catalog thumbnails pushed the payload past 900 KiB). The fix:
// split larger payloads into numbered chunk files, each well under the cap,
// and handle legacy truncated gists via guarded recovery (readRemoteState).
// A gist can also hold BOTH layouts at once while the household mixes app
// versions: an older build can only write (and only read) the single-file
// layout, so its records land in pantry-sync.json next to chunk files. Every
// readable payload is therefore merged — per record, last-write-wins — and
// never dropped: ignoring one layout would let the push delete the file that
// holds the other device's only copy of its records.
import { db, pruneTombstones, sanitizeZoneState } from '../../db/db.js'
import { repairShoppingNames } from '../../db/shoppingRepair.js'
import { serializeThumbRows, reviveThumbRows } from '../image.js'

const FILE_NAME = 'pantry-sync.json'
// Chunk layout: pantry-sync.000.json, pantry-sync.001.json, … — zero-padded so
// lexicographic order is numeric order. Up to 1000 chunks ≈ 800 MB of pantry.
const CHUNK_PREFIX = 'pantry-sync.'
const CHUNK_RE = /^pantry-sync\.(\d{3,})\.json$/
// 819,200 bytes leaves a ~100 KiB margin under GitHub's 921,600-byte cap.
const MAX_CHUNK_BYTES = 800 * 1024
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

// Fine-grained PATs (github_pat_…) cannot touch Gists at all — GitHub's own
// docs are explicit — yet the generic 401/404 wording used to send users in
// circles about an "invalid" token that was in fact the wrong *type*. Catch
// the prefix client-side, before any network call, and name the problem.
// Classic PATs (ghp_…, and the older raw 40-char tokens) skip this check and
// still get the authoritative answer from the API.
const FINE_GRAINED_PREFIX = 'github_pat_'
const fineGrainedError = () =>
  new Error(`This is a fine-grained GitHub token — those cannot use Gist sync at all. ${GIST_TOKEN_FIX}`)

// GET /user answers for any valid classic token (scopes or not) and rejects
// invalid/expired/revoked ones with 401 — a precise, early answer.
function tokenError(e, token = '') {
  if (isTimeout(e)) return e
  // Fingerprint of what was actually sent — prefix and length only, never the
  // body. It separates "the paste went wrong" (wrong prefix, or a length that
  // is not 40 — GitHub shows a classic token only once, so an incomplete
  // copy is common) from "GitHub genuinely rejects this token".
  const sent = token
    ? ` The app sent: "${token.slice(0, 4)}…" (${token.length} chars) — a classic token starts "ghp_" and is 40 chars.`
    : ''
  if (e?.ghStatus === 401)
    return new Error(
      `GitHub rejected this token — it is invalid, expired, or revoked.${sent}` +
        ` If the fingerprint above is not the token you just pasted, recopy it in full (GitHub shows a classic token only once, right after generating it). ` +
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
  if (token.startsWith(FINE_GRAINED_PREFIX)) throw fineGrainedError()
  try {
    const me = await gh(`${API}/user`, {}, token)
    return { login: me.login || '' }
  } catch (e) {
    throw tokenError(e, token)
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
  // A remote state from an older app version or a hand-edited gist may lack
  // tombstones (or a collection); treat missing as empty instead of throwing
  // an opaque "Cannot read properties of undefined" that kills sync on every
  // device — the same class of silent failure as the truncation bug.
  const localTomb = new Set((local.tombstones || []).filter((t) => t.coll === coll).map((t) => t.id))
  const remoteTomb = new Set((remote.tombstones || []).filter((t) => t.coll === coll).map((t) => t.id))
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
 * Merge one remote state into a local (or intermediate) state: per-collection
 * last-write-wins (see mergeCollections) plus the tombstone union. Chained
 * over every readable gist payload, then folded with this device's own state,
 * so a gist holding both layouts (chunks + a legacy single file written by an
 * older app version) contributes all of its records instead of one.
 */
function mergeStates(a, b) {
  return {
    v: 1,
    app: 'pantry',
    at: Date.now(),
    data: {
      zones: mergeCollections(a.data, b.data, 'zones'),
      shelves: mergeCollections(a.data, b.data, 'shelves'),
      catalog: mergeCollections(a.data, b.data, 'catalog'),
      items: mergeCollections(a.data, b.data, 'items'),
      shopping: mergeCollections(a.data, b.data, 'shopping'),
      receipts: mergeCollections(a.data, b.data, 'receipts'),
      tombstones: [...(a.data.tombstones || []), ...(b.data.tombstones || []).filter((t) => !(a.data.tombstones || []).some((x) => x.id === t.id && x.coll === t.coll))],
    },
  }
}

// ─────────────────────────── Payload chunking ───────────────────────────
// GitHub's API truncates any gist file over 921,600 bytes in its `content`
// field (verified empirically; see header). The full content lives only at
// file.raw_url, which the browser cannot fetch with the token (CORS
// preflight 403s Authorization there), so a private gist over the cap is
// unreadable by every device. Splitting the payload into chunk files — each
// written through the same api.github.com channel, each well under the cap —
// keeps any number of devices able to read the whole payload back.

function chunkName(i) {
  return `${CHUNK_PREFIX}${String(i).padStart(3, '0')}.json`
}

function isSyncFileName(name) {
  return name === FILE_NAME || CHUNK_RE.test(name)
}

/**
 * Split `text` into pieces whose UTF-8 encoding is each ≤ maxBytes, cutting
 * only on code-point boundaries — a cut inside a surrogate pair would be
 * re-encoded as U+FFFD and corrupt the reassembled JSON. JSON payloads are
 * mostly ASCII (keys, base64 thumbs), so the fast path keeps this cheap even
 * for megabyte payloads.
 */
function chunkStringByBytes(text, maxBytes) {
  const enc = new TextEncoder()
  if (enc.encode(text).length <= maxBytes) return [text]
  const chunks = []
  let cur = ''
  let curBytes = 0
  for (const ch of text) {
    const b = ch.charCodeAt(0) < 128 ? 1 : enc.encode(ch).length
    if (curBytes + b > maxBytes) {
      chunks.push(cur)
      cur = ''
      curBytes = 0
    }
    cur += ch
    curBytes += b
  }
  if (cur) chunks.push(cur)
  return chunks
}

/**
 * Build the gist `files` map for a create/update: the payload as ONE file when
 * it fits (backwards compatible with older app versions and small households),
 * otherwise numbered chunks — and `null` for every stale sync file so old
 * chunks can never be concatenated back into the payload. GitHub deletes a
 * gist file whose entry is set to null, and one POST/PATCH applies the whole
 * map atomically as a single revision. Files that are not ours are untouched.
 */
function buildGistFiles(text, existingNames = []) {
  const chunks = chunkStringByBytes(text, MAX_CHUNK_BYTES)
  const files = {}
  const names = new Set()
  chunks.forEach((content, i) => {
    const name = chunks.length === 1 ? FILE_NAME : chunkName(i)
    files[name] = { content }
    names.add(name)
  })
  for (const old of existingNames) {
    if (isSyncFileName(old) && !names.has(old)) files[old] = null
  }
  return files
}

/**
 * Full content of a gist file the API truncated. raw_url is the only channel
 * GitHub offers, but it is anonymous-only in practice — the browser cannot
 * send the token there — so this works for public gists and 404s for private
 * ones. Never throws; callers must not bet data integrity on it succeeding.
 */
async function fetchFullContent(file) {
  try {
    const res = await fetch(file.raw_url)
    if (!res.ok) return null
    return await res.text()
  } catch {
    return null
  }
}

const CORRUPT_MSG =
  'The household Gist is corrupt — its contents are not valid JSON, so no device can read them. ' +
  'Your data on this device is safe and will NOT be overwritten. To recover: sync from a device ' +
  'that still has your pantry data, or clear the Gist ID field and sync to start a fresh Gist, or ' +
  'restore from a JSON backup.'

/**
 * Read the household state from a gist object. Returns
 * { fileNames, remotes, truncatedLegacy }:
 *  • chunk files (this app's layout) are reassembled in order, then parsed once;
 *  • the legacy single file is parsed normally — and is read EVEN WHEN chunk
 *    files also exist: a device still running an older app version can only
 *    write pantry-sync.json (it cannot parse chunks), and a push that ignored
 *    that layout would delete the file and lose those records for good. Every
 *    readable payload is returned; the caller merges them all;
 *  • a file GitHub truncated (over 900 KiB) cannot be read through the API by
 *    ANY device — we try the anonymous raw_url read, and if that fails we flag
 *    truncatedLegacy so the caller can run guarded recovery;
 *  • content that exists but cannot be parsed is corruption: throwing here is
 *    what stops a later push from overwriting data this device could not read
 *    — unless another layout already yielded readable state, in which case the
 *    unread file is stale garbage the push deletes.
 */
async function readRemoteState(gist) {
  const files = gist.files || {}
  const fileNames = Object.keys(files)
  const remotes = []
  let truncatedLegacy = false

  // Only genuine pantry payloads with a data section are remote state;
  // anything else under these names is ignored, never merged or trusted.
  const accept = (parsed) => {
    if (parsed && parsed.app === 'pantry' && parsed.data) remotes.push(parsed)
  }
  const chunkNames = fileNames.filter((n) => CHUNK_RE.test(n)).sort()
  if (chunkNames.length) {
    let text = ''
    for (const name of chunkNames) {
      const f = files[name] || {}
      let content = f.content || ''
      if (f.truncated) {
        // Chunks are kept well under the cap, so this should never happen —
        // but a truncated chunk would silently corrupt the reassembly, so try
        // the full content and fail loudly rather than push over it.
        const full = await fetchFullContent(f)
        if (full == null)
          throw new Error(
            `GitHub truncated the sync chunk "${name}" and its full content cannot be fetched — sync stopped to protect your data. ` +
              'Delete the Gist on github.com, clear the Gist ID field, and sync to start fresh.'
          )
        content = full
      }
      text += content
    }
    try {
      accept(JSON.parse(text))
    } catch {
      throw new Error(CORRUPT_MSG)
    }
  }
  // The single-file layout. With chunk files present, only FILE_NAME itself
  // counts — the first-file fallback below would otherwise pick up a chunk.
  const file = chunkNames.length
    ? files[FILE_NAME]
    : fileNames.includes(FILE_NAME)
      ? files[FILE_NAME]
      : fileNames.length
        ? files[fileNames[0]] // gists created by older versions
        : null
  if (!file) return { fileNames, remotes, truncatedLegacy }
  if (file.truncated) {
    // Over GitHub's 900 KiB API cap: unreadable through the API by every
    // device. Try the anonymous raw_url read (the only full-content channel);
    // if that fails, flag for guarded recovery instead of stranding the
    // household with a permanent "sync failed".
    const full = await fetchFullContent(file)
    if (full != null) {
      try {
        accept(JSON.parse(full))
      } catch {
        /* full content also unreadable as JSON — fall through to recovery */
      }
    }
    // Recovery only matters when NO layout yielded readable state; if the
    // chunks parsed fine, the truncated legacy file is unreachable garbage
    // this push deletes.
    if (!remotes.length) truncatedLegacy = true
    return { fileNames, remotes, truncatedLegacy }
  }
  if (!file.content) return { fileNames, remotes, truncatedLegacy } // empty file: nothing stored yet
  try {
    accept(JSON.parse(file.content))
  } catch {
    // Corrupt single file: fatal only when it is the only state we have —
    // pushing over unreadable content could destroy the household's data.
    if (!remotes.length) throw new Error(CORRUPT_MSG)
  }
  return { fileNames, remotes, truncatedLegacy }
}

/**
 * Sync now: pull the household gist, merge, push the merged state back.
 * @returns {Promise<{gistId: string, at: number, counts: object, recovered: boolean}>}
 */
export async function syncNow(settings, onStep = () => {}) {
  const token = String(settings.sync.token || '').trim()
  if (!token) throw new Error('Add a GitHub Personal Access Token first (Settings → Household Sync)')
  if (token.startsWith(FINE_GRAINED_PREFIX)) throw fineGrainedError()
  const savedGistId = normalizeGistId(settings.sync.gistId)

  // Verify the token up front so a bad token gets a precise message before any
  // gist call runs (previously a wrong-scope or fine-grained token produced a
  // bare "GitHub 404: Not Found" from the gist endpoints).
  onStep('check')
  let login = ''
  try {
    login = (await gh(`${API}/user`, {}, token)).login || ''
  } catch (e) {
    throw tokenError(e, token)
  }

  onStep('pull')
  let remotes = []
  let gistId = savedGistId
  let fileNames = []
  let truncatedLegacy = false
  let recovered = false

  if (gistId) {
    try {
      const gist = await gh(`${API}/gists/${gistId}`, {}, token)
      // Every readable payload in the gist: chunk files when present, plus the
      // single pantry-sync.json (or, for gists created by older versions, the
      // first file) — a gist can hold both layouts at once while the household
      // mixes app versions, and each holds records the other lacks.
      // readRemoteState also flags gists whose file GitHub truncated at the
      // 900 KiB API cap — JSON.parse on that truncated JSON used to throw on
      // every device and silently break cross-device sync forever.
      const read = await readRemoteState(gist)
      fileNames = read.fileNames
      remotes = read.remotes
      truncatedLegacy = !!read.truncatedLegacy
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
  if (remotes.length) {
    onStep('merge')
    // Fold each readable payload in turn; per-record last-write-wins with
    // tombstones respected throughout, so rows from the chunk layout and the
    // legacy layout both survive into the merged state.
    for (const remote of remotes) merged = mergeStates(merged, remote)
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

  // Guarded recovery for a legacy truncated gist (see readRemoteState): the
  // remote file is over GitHub's 900 KiB API read cap, so NO device can read
  // it back — failing hard would strand the household with a permanent
  // "sync failed". Re-push this device's data as chunks (the stale file is
  // deleted in the same atomic revision), but ONLY when this device actually
  // holds data; an empty device must never overwrite an unreadable remote.
  // Records that existed only in the unreadable remote are lost only if no
  // device still holds them; any device that does will re-merge them on its
  // next sync (per-record last-write-wins).
  if (truncatedLegacy) {
    const hasLocalData =
      local.data.items.length || local.data.catalog.length ||
      local.data.shopping.length || local.data.receipts.length
    if (!hasLocalData) {
      throw new Error(
        `The household Gist "${gistId}" is larger than GitHub's 900 KB API read limit, so no device can read it back, ` +
          'and this device has no data to restore it with. Sync first from a device that still has your pantry data ' +
          '(it will replace the unreadable Gist), or delete the Gist on github.com and clear the Gist ID field here to start fresh.'
      )
    }
    recovered = true
  }

  onStep('push')
  const payload = JSON.stringify(merged)
  // Split the payload into chunk files when it exceeds the cap, so GitHub's
  // 921,600-byte per-file truncation can never bite what we write; stale sync
  // files are deleted in the same atomic revision (see buildGistFiles).
  const files = buildGistFiles(payload, gistId ? fileNames : [])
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
            files,
          }),
        },
        token
      )
    } catch (e) {
      if (isTimeout(e)) throw e
      if (e?.ghStatus === 401) throw tokenError(e, token)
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
          body: JSON.stringify({ files }),
        },
        token
      )
    } catch (e) {
      if (isTimeout(e)) throw e
      if (e?.ghStatus === 401) throw tokenError(e, token)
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

  return { gistId, at: Date.now(), counts: merged.data, login, recovered }
}
