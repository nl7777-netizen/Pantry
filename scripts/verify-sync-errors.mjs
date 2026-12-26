// Verification for the GitHub Gist sync error-handling fix (the reported
// "Sync failed: GitHub 404: Not Found" with no guidance).
//
//   node scripts/verify-sync-errors.mjs   (needs vite preview on :4173)
//
// A pre-document fetch stub mocks api.github.com so every failure mode is
// deterministic — no real tokens, no network, no rate limits. Assertions
// describe the FIXED behaviour:
//
//  1. Invalid/expired token (401 on GET /user) → "GitHub rejected this token…"
//  2. Token without gist scope / fine-grained (404 on POST /gists — the exact
//     reported bug) → actionable "refused to create the household gist" + the
//     classic-token fix text, not a bare "GitHub 404: Not Found".
//  3. Happy path → "Synced ✓ … · <login>" and the new Gist ID is persisted
//     into the Gist ID field.
//  4. Saved Gist ID no longer visible (404 on GET /gists/<id>) → explicit
//     "cannot see Gist" error and NO silent gist recreation (no POST /gists).
//  5. "Check token" button verifies independently (401 → rejected; 200 →
//     "Token OK — GitHub account: …").
//  6. Setup instructions warn that fine-grained tokens do not support Gists.
//
// Chunking / truncation-recovery scenarios (the cross-device sync fix):
//
//  7. Payload over GitHub's 921,600-byte single-file cap → split into chunk
//     files each ≤800 KB; a chunked gist is pulled back, reassembled, merged
//     and re-pushed as chunks.
//  8. Gist holding chunk files → reassembled and merged; the push replaces
//     them with a single small file and deletes the stale chunks in the same
//     atomic revision.
//  9. Legacy truncated gist (over the 900 KiB API read cap, unreadable by
//     every device) → raw_url attempted, this device's data re-pushed, the
//     stale file replaced, recovery warning shown (instead of a permanent
//     "sync failed").
//  10. Truncated gist whose raw_url read succeeds (public gist) → full remote
//     recovered and merged normally, no warning.
//  11. Corrupt remote content → hard error, NO push (data-loss guard).
//  12. Shopping-list round-trip: rows seeded on this device (the exact shape
//     ensureShoppingEntry writes) survive push → pull → merge → apply and
//     come back visible through the same createdAt index the ShoppingList UI
//     queries — a row that loses createdAt in transit is invisible even when
//     the store holds it.
//  13. Mixed-layout gist — chunk files AND a readable legacy pantry-sync.json
//     in the same gist (what a household with mixed app versions looks like,
//     since an older build can only write the single file): both layouts
//     merge, no device's records are dropped, and the push converges the gist
//     to one file, deleting the stale chunks in the same revision.
//  14. Fine-grained token (github_pat_…) → exact pre-flight rejection with
//     ZERO network calls (GitHub's token page defaults to fine-grained, so
//     pasting one was the most common path into the generic "invalid token"
//     message); the same pre-flight guards the "Check token" button.
//  15. Wire-level token integrity: every api.github.com request carries the
//     stored token verbatim ("Bearer <token>", trimmed, unencoded) — proof
//     the app sends exactly what was pasted, so a 401 always means the token
//     itself, never a mangled copy.

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const BASE = process.env.BASE_URL || 'http://localhost:4173'
const PORT = Number(process.env.CDP_PORT || 9247)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const results = []
const record = (name, pass, detail = '') => {
  results.push({ name, pass })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
}

/* ---------- CDP plumbing (same pattern as scripts/repro-settings.mjs) ---------- */

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  }
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id
    pending.set(mid, res)
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.error) throw new Error(r.error.message)
    return r.result?.result?.value
  }
  // For scripts that return a promise (direct IndexedDB access).
  const evalJsAsync = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.error) throw new Error(r.error.message)
    if (r.exceptionDetails)
      throw new Error('page exception: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
    return r.result?.result?.value
  }
  return { send, evalJs, evalJsAsync, close: () => ws.close() }
}

async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'pantry-syncverify-'))
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
    'about:blank',
  ], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return { chrome, profile, target: page }
    } catch { /* not up yet */ }
    await sleep(200)
  }
  chrome.kill()
  throw new Error('Chrome DevTools never came up')
}

/* ---------- in-page fetch stub: deterministic api.github.com ---------- */

const STUB = `(() => {
  const realFetch = window.fetch.bind(window)
  window.__mock = { mode: 'ok', log: [], authLog: [], writes: [], gist: null, rawFull: null }
  const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } })
  const gistFile = (name, content) => ({ filename: name, content, truncated: false, raw_url: 'https://gist.githubusercontent.com/raw/' + name })
  // GitHub gist semantics: a files entry sets the file's content; a null entry
  // deletes the file. One POST/PATCH applies the whole map atomically.
  const applyFiles = (body) => {
    if (!window.__mock.gist) window.__mock.gist = { id: 'mocked0000000000000000000000000000000000', files: {} }
    for (const [name, f] of Object.entries((body && body.files) || {})) {
      if (f == null) delete window.__mock.gist.files[name]
      else window.__mock.gist.files[name] = gistFile(name, f.content)
    }
  }
  window.fetch = async (url, opts) => {
    const u = String(url)
    // gist.githubusercontent.com is the raw-content channel. In the real
    // endpoint the browser can only reach it anonymously (its CORS preflight
    // 403s any request carrying Authorization), so the stub mirrors that:
    // m.rawFull set → public gist (full content reachable), null → private
    // (404). The app must never bet data integrity on this succeeding.
    if (u.includes('gist.githubusercontent.com')) {
      const m0 = window.__mock
      m0.log.push('GET ' + u)
      if (m0.rawFull != null) return new Response(m0.rawFull, { status: 200 })
      return json({ message: 'Not Found' }, 404)
    }
    if (!u.includes('api.github.com')) return realFetch(url, opts)
    const m = window.__mock
    const method = ((opts && opts.method) || 'GET').toUpperCase()
    m.log.push(method + ' ' + u)
    // Wire-level record of the Authorization header every api.github.com
    // request carries — scenario 15 asserts it is the stored token verbatim.
    const hdr = (opts && opts.headers) || {}
    m.authLog.push({ method, u, auth: hdr.Authorization || hdr.authorization || null })
    const isUser = method === 'GET' && u.endsWith('/user')
    const isGistCreate = method === 'POST' && u.endsWith('/gists')
    const isGistGet = method === 'GET' && u.includes('/gists/')
    const isGistPatch = method === 'PATCH' && u.includes('/gists/')
    if (m.mode === 'invalid') {
      if (isUser) return json({ message: 'Bad credentials' }, 401)
    }
    if (m.mode === 'noscope') {
      // The reported bug: token verifies, but GitHub refuses gist creation
      // with a bare 404 (fine-grained token, or classic without gist scope).
      if (isUser) return json({ login: 'testuser' })
      if (isGistCreate) return json({ message: 'Not Found' }, 404)
    }
    if (m.mode === 'ok') {
      if (isUser) return json({ login: 'testuser' })
      if (isGistCreate) return json({ id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90' }, 201)
      if (isGistPatch) return json({ id: u.split('/gists/')[1].split('?')[0] })
    }
    if (m.mode === 'stale') {
      if (isUser) return json({ login: 'testuser' })
      if (isGistGet) return json({ message: 'Not Found' }, 404)
    }
    if (m.mode === 'chunk' || m.mode === 'trunc' || m.mode === 'truncraw' || m.mode === 'corrupt') {
      // Stateful in-memory gist (minus GitHub's 900 KiB truncation, which is
      // what these scenarios test against). GET returns whatever the scenario
      // fixture — or an earlier sync in this run — left in m.gist; POST/PATCH
      // apply the files map exactly like the real API and record it in
      // m.writes for assertions.
      if (isUser) return json({ login: 'testuser' })
      if (isGistCreate) {
        const body = JSON.parse(opts.body || '{}')
        m.writes.push({ method: 'POST', files: body.files || {} })
        applyFiles(body)
        return json({ id: window.__mock.gist.id }, 201)
      }
      if (isGistGet) {
        if (!m.gist) return json({ message: 'Not Found' }, 404)
        return json({ id: m.gist.id, files: m.gist.files })
      }
      if (isGistPatch) {
        if (!m.gist) return json({ message: 'Not Found' }, 404)
        const body = JSON.parse(opts.body || '{}')
        m.writes.push({ method: 'PATCH', files: body.files || {} })
        applyFiles(body)
        return json({ id: m.gist.id })
      }
    }
    return json({ message: 'unmocked call: ' + method + ' ' + u }, 500)
  }
})()`

/* ---------- in-page helpers ---------- */

const clickButton = (label) => `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().includes(${JSON.stringify(label)}))
  if (!b) return 'NOT FOUND'
  if (b.disabled) return 'DISABLED'
  b.click()
  return 'clicked'
})()`

const setToken = (value) => `(() => {
  const inp = [...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith('ghp_'))
  if (!inp) return 'NOT FOUND'
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  set.call(inp, ${JSON.stringify(value)})
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  return 'set'
})()`

const gistIdFieldValue = `(() => {
  const inp = [...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith('e.g. a1b2'))
  return inp ? inp.value : 'NOT FOUND'
})()`

// Dismiss any leftover toasts so a previous scenario's message can never be
// mistaken for the current one's (toasts live 4.2s; scenarios run back-to-back).
const dismissToasts = `(() => {
  for (const b of document.querySelectorAll('[aria-label="Dismiss"]')) b.click()
  return 'ok'
})()`

// 'idle' once the sync button reads "Sync now", is enabled and not spinning.
const syncIdle = `(() => {
  const b = [...document.querySelectorAll('button')].find(x => /Sync now|Syncing \\(/.test(x.textContent))
  if (!b) return 'NOT FOUND'
  return (b.textContent.includes('Sync now') && !b.disabled && !b.querySelector('.animate-spin')) ? 'idle' : 'busy'
})()`

const bodyText = 'document.body.innerText'
const mockLog = 'JSON.stringify(window.__mock.log)'
const mockAuthLog = 'JSON.stringify(window.__mock.authLog)'

// ── chunking / truncation-recovery helpers (scenarios 7–11) ──────────────

// Same native-setter trick as setToken, for the Gist ID field.
const setGistId = (value) => `(() => {
  const inp = [...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith('e.g. a1b2'))
  if (!inp) return 'NOT FOUND'
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  set.call(inp, ${JSON.stringify(value)})
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  return 'set'
})()`

// Direct IndexedDB access (the app's Dexie connection stays usable — opening
// the same DB without a version change just adds a connection).
const idb = (body) => `(async () => {
  const dbx = await new Promise((res, rej) => {
    const rq = indexedDB.open('PantryDB')
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  try {
${body}
  } finally {
    dbx.close()
  }
})()`

// Seed n items with ~32 KB base64 thumbnails: 45 × 32 KB ≈ 1.4 MB, past
// GitHub's 921,600-byte single-file cap — the payload size that broke
// cross-device sync for photo-heavy households.
const seedBigItems = (n, thumbChars) => idb(`
  const now = Date.now()
  const thumb = 'data:image/jpeg;base64,' + 'A'.repeat(${thumbChars})
  const rows = []
  for (let i = 0; i < ${n}; i++) {
    rows.push({ id: 'seed-big-' + i, catalogId: null, zoneId: 'pantry', shelfId: null,
      name: 'Bulk item ' + i, qty: 1, unit: 'pcs', iconId: 'box', tint: '',
      expiryDate: '', updatedAt: now + i, thumb })
  }
  await new Promise((res, rej) => {
    const tx = dbx.transaction('items', 'readwrite')
    const store = tx.objectStore('items')
    for (const r of rows) store.put(r) // raw IDB has no bulkPut (that is Dexie)
    tx.oncomplete = res
    tx.onerror = () => rej(tx.error)
  })
  return await new Promise((res, rej) => {
    const rq = dbx.transaction('items').objectStore('items').count()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
`)

const countItems = idb(`
  return await new Promise((res, rej) => {
    const rq = dbx.transaction('items').objectStore('items').count()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
`)

const clearItems = idb(`
  await new Promise((res, rej) => {
    const tx = dbx.transaction('items', 'readwrite')
    tx.objectStore('items').clear()
    tx.oncomplete = res
    tx.onerror = () => rej(tx.error)
  })
  return 'cleared'
`)

const getItemName = (id) => idb(`
  const row = await new Promise((res, rej) => {
    const rq = dbx.transaction('items').objectStore('items').get(${JSON.stringify(id)})
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  return row ? row.name : null
`)

const mockWritesMeta = `JSON.stringify(window.__mock.writes.map(w => ({
  method: w.method,
  names: Object.keys(w.files),
  nulls: Object.entries(w.files).filter(([, v]) => v == null).map(([k]) => k),
})))`
const mockGistNames = `JSON.stringify(window.__mock.gist ? Object.keys(window.__mock.gist.files) : null)`
const mockGistMaxBytes = `(() => {
  if (!window.__mock.gist) return -1
  const enc = new TextEncoder()
  let max = 0
  for (const f of Object.values(window.__mock.gist.files)) max = Math.max(max, enc.encode(f.content).length)
  return max
})()`
const mockGistFileParses = (name) => `(() => {
  const f = window.__mock.gist && window.__mock.gist.files[${JSON.stringify(name)}]
  if (!f) return 'missing'
  try { const o = JSON.parse(f.content); return o && o.app === 'pantry' ? 'ok' : 'wrong-app' } catch { return 'invalid-json' }
})()`
const mockHasRawAttempt = `JSON.stringify(window.__mock.log.some(l => l.includes('gist.githubusercontent.com')))`

// Gist fixtures, injected in-page.
// A truncated legacy gist: exactly what GitHub returns for a file over the
// 921,600-byte API cap — content cut short, truncated:true, full content
// only reachable via raw_url (anonymous-only from the browser).
const setTruncatedGist = `
  window.__mock.gist = { id: 'legacy1234567890abcdef1234567890', files: {
    'pantry-sync.json': { filename: 'pantry-sync.json',
      content: '{"app":"pantry","v":1,"data":{"items":[{"id":"gone","updatedAt":1',
      truncated: true, raw_url: 'https://gist.githubusercontent.com/raw/pantry-sync.json' },
  } }
`
// A small valid state delivered as three chunk files (this app's chunk
// layout), to prove reassembly + stale-chunk deletion.
const setSmallChunkedGist = `
  const state = { app: 'pantry', v: 1, at: Date.now(), data: { items: [
    { id: 'remote-small-1', name: 'Remote Small Item', zoneId: 'pantry', catalogId: null,
      qty: 2, unit: 'pcs', iconId: 'box', tint: '', updatedAt: Date.now() },
  ] } }
  const text = JSON.stringify(state)
  const a = Math.floor(text.length / 3), b = Math.floor((2 * text.length) / 3)
  const f = (name, content) => ({ filename: name, content, truncated: false, raw_url: '' })
  window.__mock.gist = { id: 'small1234567890abcdef1234567890', files: {
    'pantry-sync.000.json': f('pantry-sync.000.json', text.slice(0, a)),
    'pantry-sync.001.json': f('pantry-sync.001.json', text.slice(a, b)),
    'pantry-sync.002.json': f('pantry-sync.002.json', text.slice(b)),
  } }
`
// Valid state reachable via the anonymous raw_url (the public-gist case).
const setRawFullState = `
  window.__mock.rawFull = JSON.stringify({ app: 'pantry', v: 1, at: Date.now(), data: { items: [
    { id: 'remote-item-x', name: 'Remote Only Item', zoneId: 'pantry', catalogId: null,
      qty: 1, unit: 'pcs', iconId: 'box', tint: '', updatedAt: Date.now() + 1000000000 },
  ] } })
`

// Shopping-list fixtures: rows in the exact shape ensureShoppingEntry writes
// (createdAt present — the ShoppingList UI queries db.shopping.orderBy(
// 'createdAt'), so a row that loses createdAt during sync is invisible in the
// app even when the store holds it).
const seedShopping = (rows) => idb(`
  await new Promise((res, rej) => {
    const tx = dbx.transaction('shopping', 'readwrite')
    const store = tx.objectStore('shopping')
    for (const r of ${JSON.stringify(rows)}) store.put(r)
    tx.oncomplete = res
    tx.onerror = () => rej(tx.error)
  })
  return 'seeded'
`)

const clearShopping = idb(`
  await new Promise((res, rej) => {
    const tx = dbx.transaction('shopping', 'readwrite')
    tx.objectStore('shopping').clear()
    tx.oncomplete = res
    tx.onerror = () => rej(tx.error)
  })
  return 'cleared'
`)

// Rows as the shopping UI sees them: the createdAt index, the same query as
// ShoppingList.jsx — proves rows are visible to the app, not merely stored.
const shoppingIdsByCreatedAt = idb(`
  const rows = await new Promise((res, rej) => {
    const rq = dbx.transaction('shopping').objectStore('shopping').index('createdAt').getAll()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  return JSON.stringify(rows.map((r) => r.id).sort())
`)

const shoppingCount = idb(`
  return await new Promise((res, rej) => {
    const rq = dbx.transaction('shopping').objectStore('shopping').count()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
`)

// A gist holding BOTH layouts at once — chunk files plus a readable legacy
// pantry-sync.json — what a household with mixed app versions looks like:
// the older build can only write (and only read) the single file. The chunk
// payload carries an item; the legacy payload carries a shopping row. A read
// that looks at only one layout loses the other side's records on the next
// push, which deletes the unread file.
const setMixedLayoutGist = `
  const now = Date.now()
  const chunkState = { app: 'pantry', v: 1, at: now - 100000, data: { items: [
    { id: 'mixed-chunk-item-1', name: 'Mixed Chunk Item', zoneId: 'pantry', catalogId: null,
      qty: 1, unit: 'pcs', iconId: 'box', tint: '', updatedAt: now - 100000 },
  ] } }
  const legacyState = { app: 'pantry', v: 1, at: now, data: { shopping: [
    { id: 'mixed-legacy-shop-1', catalogId: null, name: 'Legacy Shopping Row', qty: 3, unit: 'pcs',
      iconId: 'box', tint: '', category: 'other', zoneId: 'pantry', checked: false, auto: false,
      createdAt: now, updatedAt: now },
  ] } }
  const ct = JSON.stringify(chunkState)
  const mid = Math.floor(ct.length / 2)
  const f = (name, content) => ({ filename: name, content, truncated: false, raw_url: '' })
  window.__mock.gist = { id: 'mixed1234567890abcdef1234567890', files: {
    'pantry-sync.000.json': f('pantry-sync.000.json', ct.slice(0, mid)),
    'pantry-sync.001.json': f('pantry-sync.001.json', ct.slice(mid)),
    'pantry-sync.json': f('pantry-sync.json', JSON.stringify(legacyState)),
  } }
`

// Shopping ids currently inside one file of the mock gist (parse + extract).
const gistFileShoppingIds = (name) => `(() => {
  const f = window.__mock.gist && window.__mock.gist.files[${JSON.stringify(name)}]
  if (!f) return 'missing'
  try { const o = JSON.parse(f.content)
    return JSON.stringify(((o.data || {}).shopping || []).map((r) => r.id).sort())
  } catch { return 'invalid-json' }
})()`

async function waitSyncIdle(client, timeoutMs = 30000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    if ((await client.evalJs(syncIdle)) === 'idle') return true
    await sleep(300)
  }
  return false
}

// Clean slate → set mock mode → wait idle → click → poll for the needle.
async function runSyncScenario(client, mode, needle) {
  await client.evalJs(dismissToasts)
  await client.evalJs(`window.__mock.mode = ${JSON.stringify(mode)}; window.__mock.log = []; window.__mock.authLog = []; 'ok'`)
  await waitSyncIdle(client)
  const clickRes = await client.evalJs(clickButton('Sync now'))
  if (clickRes !== 'clicked') return { ok: false, why: 'click: ' + clickRes }
  const t0 = Date.now()
  while (Date.now() - t0 < 25000) {
    const text = await client.evalJs(bodyText)
    if (text.includes(needle)) return { ok: true, text }
    await sleep(300)
  }
  return { ok: false, why: 'toast never appeared', text: await client.evalJs(bodyText) }
}

// Scenario runner for the chunking/recovery tests: setupJs configures the
// mock (mode, gist fixture, raw_url content, resets log/writes); then sync
// runs and the needle text is awaited.
async function runMockScenario(client, setupJs, needle) {
  await client.evalJs(dismissToasts)
  const setupRes = await client.evalJs(`(() => { ${setupJs} return 'ok' })()`)
  if (setupRes !== 'ok') return { ok: false, why: 'setup: ' + setupRes }
  await waitSyncIdle(client)
  const clickRes = await client.evalJs(clickButton('Sync now'))
  if (clickRes !== 'clicked') return { ok: false, why: 'click: ' + clickRes }
  const t0 = Date.now()
  while (Date.now() - t0 < 25000) {
    const text = await client.evalJs(bodyText)
    if (text.includes(needle)) return { ok: true, text }
    await sleep(300)
  }
  return { ok: false, why: 'toast never appeared', text: await client.evalJs(bodyText) }
}

/* ---------- run ---------- */

const A = await launchChrome()
const client = await connect(A.target.webSocketDebuggerUrl)
await client.send('Runtime.enable')
await client.send('Page.enable')
await client.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB })

try {
  /* 0. Open Settings → Sync & Backup, enter a token */
  await client.send('Page.navigate', { url: BASE + '/#/settings' })
  await sleep(3500)
  const tabClicked = await client.evalJs(clickButton('Sync & Backup'))
  if (tabClicked !== 'clicked') throw new Error('Sync & Backup tab not clickable: ' + tabClicked)
  await sleep(700)
  const tokSet = await client.evalJs(setToken('ghp_verifyFakeToken000'))
  if (tokSet !== 'set') throw new Error('token input not found: ' + tokSet)
  await sleep(400)

  /* 6. Setup instructions warn about fine-grained tokens */
  {
    const text = await client.evalJs(bodyText)
    record('6. instructions warn fine-grained tokens do not support Gists',
      /fine-grained tokens do not support Gist sync/i.test(text),
      /fine-grained/.test(text) ? 'warning present' : 'warning missing')
  }

  /* 1. Invalid/expired token → precise rejection message */
  {
    const r = await runSyncScenario(client, 'invalid', 'GitHub rejected this token')
    record('1. invalid token (401 on /user) → "GitHub rejected this token…"',
      r.ok, r.ok ? 'message shown' : r.why)
  }

  /* 2. THE REPORTED BUG: token OK but gist creation 404s → actionable fix */
  {
    const r = await runSyncScenario(client, 'noscope', 'refused to create the household gist')
    const both = r.ok && r.text.includes('Fine-grained tokens do not support Gists') && r.text.includes('tick the "gist" box only')
    record('2. gist-create 404 (the reported bug) → actionable classic-token fix',
      both, r.ok ? (both ? 'refusal + full fix text shown' : 'refusal shown but fix text incomplete') : r.why)
  }

  /* 3. Happy path → success toast with login + gist ID persisted to the field */
  {
    const r = await runSyncScenario(client, 'ok', 'Synced ✓')
    await waitSyncIdle(client)
    const field = await client.evalJs(gistIdFieldValue)
    const fieldOk = field === 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    const toastOk = r.ok && r.text.includes('testuser')
    record('3. happy path → "Synced ✓ … · testuser" + Gist ID field populated',
      toastOk && fieldOk, r.ok ? `toast=${toastOk}; field=${field.slice(0, 12)}…` : r.why)
  }

  /* 4. Saved Gist ID gone (404 on GET) → explicit error, NO silent recreate */
  {
    const r = await runSyncScenario(client, 'stale', 'cannot see Gist')
    const log = JSON.parse(await client.evalJs(mockLog) || '[]')
    const didCreate = log.some((l) => l.startsWith('POST https://api.github.com/gists'))
    const didGet = log.some((l) => l.startsWith('GET https://api.github.com/gists/a1b2c3d4'))
    record('4. stale Gist ID (404 on GET) → "cannot see Gist" + no silent recreation',
      r.ok && didGet && !didCreate,
      r.ok ? `error shown; GET=${didGet}; silent-POST=${didCreate}` : r.why)
  }

  /* 5. "Check token" button verifies independently of syncing */
  {
    await client.evalJs(dismissToasts)
    await client.evalJs(`window.__mock.mode = 'invalid'; 'ok'`)
    const clickRes = await client.evalJs(clickButton('Check token'))
    if (clickRes !== 'clicked') throw new Error('Check token not clickable: ' + clickRes)
    let ok1 = false
    for (let i = 0; i < 40 && !ok1; i++) {
      ok1 = (await client.evalJs(bodyText)).includes('GitHub rejected this token')
      if (!ok1) await sleep(300)
    }
    await client.evalJs(`window.__mock.mode = 'ok'; 'ok'`)
    const clickRes2 = await client.evalJs(clickButton('Check token'))
    if (clickRes2 !== 'clicked') throw new Error('Check token (2nd) not clickable: ' + clickRes2)
    let ok2 = false
    for (let i = 0; i < 40 && !ok2; i++) {
      ok2 = (await client.evalJs(bodyText)).includes('Token OK — GitHub account: testuser')
      if (!ok2) await sleep(300)
    }
    record('5. "Check token" button: 401 → rejected; 200 → "Token OK — account"',
      ok1 && ok2, ok1 && ok2 ? 'both states verified' : `invalid=${ok1}, valid=${ok2}`)
  }

  /* 7. Chunked push + chunked pull: a payload over GitHub's 921,600-byte
     single-file cap is split into chunk files, each well under the cap —
     the old code wrote one oversized file that GitHub silently truncated,
     so every device's pull threw on truncated JSON and sync failed forever
     (the reported cross-device sync bug). */
  {
    await client.evalJs(setGistId(''))
    await client.evalJs(dismissToasts)
    await client.evalJs(`(() => { const m = window.__mock; m.mode = 'chunk'; m.log = []; m.writes = []; m.gist = null; m.rawFull = null; return 'ok' })()`)
    const seeded = await client.evalJsAsync(seedBigItems(45, 32768))
    await waitSyncIdle(client)
    const click1 = await client.evalJs(clickButton('Sync now'))
    let r1 = { ok: false, why: 'click: ' + click1 }
    if (click1 === 'clicked') {
      const t0 = Date.now()
      let lastText = ''
      while (Date.now() - t0 < 25000) {
        lastText = await client.evalJs(bodyText)
        if (lastText.includes(seeded + ' items')) { r1 = { ok: true, text: lastText }; break }
        await sleep(300)
      }
      if (!r1.ok) r1.why = 'toast never appeared; last body: ' + lastText.replace(/\s+/g, ' ').slice(0, 160)
    }
    const chunkRe = /^pantry-sync\.\d{3,}\.json$/
    const names1 = JSON.parse((await client.evalJs(mockGistNames)) || 'null')
    const allChunks1 = Array.isArray(names1) && names1.length >= 2 && names1.every((n) => chunkRe.test(n))
    const maxBytes = await client.evalJs(mockGistMaxBytes)
    // Second sync: pull the chunked gist back, re-merge, re-push.
    await client.evalJs(dismissToasts)
    await client.evalJs(`window.__mock.writes = []; window.__mock.log = []; 'ok'`)
    await waitSyncIdle(client)
    const click2 = await client.evalJs(clickButton('Sync now'))
    let r2 = { ok: false, why: 'click: ' + click2 }
    if (click2 === 'clicked') {
      const t0 = Date.now()
      let lastText = ''
      while (Date.now() - t0 < 25000) {
        lastText = await client.evalJs(bodyText)
        if (lastText.includes('Synced ✓')) { r2 = { ok: true, text: lastText }; break }
        await sleep(300)
      }
      if (!r2.ok) r2.why = 'toast never appeared; last body: ' + lastText.replace(/\s+/g, ' ').slice(0, 160)
    }
    const writes2 = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const didPatch = writes2.some((w) => w.method === 'PATCH')
    const names2 = JSON.parse((await client.evalJs(mockGistNames)) || 'null')
    const allChunks2 = Array.isArray(names2) && names2.every((n) => chunkRe.test(n))
    const countAfter = await client.evalJsAsync(countItems)
    const pass = r1.ok && r2.ok && allChunks1 && maxBytes > 0 && maxBytes <= 819200 && didPatch && allChunks2 && countAfter === seeded
    record('7. large payload → chunk files ≤800 KB each; chunked pull+merge+re-push',
      pass,
      pass ? `chunks=${names1.length}; max=${maxBytes}B; count=${countAfter}` :
      `r1=${r1.ok}(${r1.why}); r2=${r2.ok}(${r2.why}); chunks1=${JSON.stringify(names1)}; max=${maxBytes}; patch=${didPatch}; count=${countAfter}`)
  }

  /* 8. Chunked pull + stale-chunk deletion: a gist holding three chunk files
     is reassembled and merged; the push replaces them with a single small
     file and deletes the stale chunks in the same atomic revision. */
  {
    await client.evalJsAsync(clearItems)
    const r = await runMockScenario(client, `
      window.__mock.mode = 'chunk'
      window.__mock.log = []
      window.__mock.writes = []
      ${setSmallChunkedGist}
    `, 'Synced ✓')
    const names = JSON.parse((await client.evalJs(mockGistNames)) || 'null')
    const writes = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const last = writes[writes.length - 1]
    const nullsOk = !!last && last.method === 'PATCH' &&
      ['pantry-sync.000.json', 'pantry-sync.001.json', 'pantry-sync.002.json'].every((n) => last.nulls.includes(n))
    const remoteMerged = (await client.evalJsAsync(getItemName('remote-small-1'))) === 'Remote Small Item'
    const pass = r.ok && Array.isArray(names) && names.length === 1 && names[0] === 'pantry-sync.json' && nullsOk && remoteMerged
    record('8. chunked gist reassembled + merged; push replaces chunks with one file (stale chunks deleted)',
      pass,
      pass ? 'reassembly + merge + null-delete verified' :
      `r=${r.ok}(${r.why}); names=${JSON.stringify(names)}; nulls=${JSON.stringify(last && last.nulls)}; merged=${remoteMerged}`)
  }

  /* 9. Guarded recovery of a legacy truncated gist (over GitHub's 900 KiB
     API read cap, unreadable by every device): this device's data is re-pushed
     as a valid file and the stale truncated file is replaced — instead of the
     old "sync failed" loop that stranded the household. */
  {
    await client.evalJs(setGistId('legacy1234567890abcdef1234567890'))
    const r = await runMockScenario(client, `
      window.__mock.mode = 'trunc'
      window.__mock.log = []
      window.__mock.writes = []
      window.__mock.rawFull = null
      ${setTruncatedGist}
    `, 're-pushed to it')
    const names = JSON.parse((await client.evalJs(mockGistNames)) || 'null')
    const writes = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const last = writes[writes.length - 1]
    const parses = await client.evalJs(mockGistFileParses('pantry-sync.json'))
    const rawTried = (await client.evalJs(mockHasRawAttempt)) === 'true'
    const replaced = Array.isArray(names) && names.length === 1 && names[0] === 'pantry-sync.json' && parses === 'ok' &&
      !!last && last.method === 'PATCH' && last.nulls.length === 0
    const pass = r.ok && replaced && rawTried
    record('9. truncated legacy gist → raw_url attempted, device data re-pushed, stale file replaced',
      pass,
      pass ? 'recovery verified' :
      `r=${r.ok}(${r.why}); names=${JSON.stringify(names)}; parses=${parses}; raw=${rawTried}; last=${JSON.stringify(last && last.method)}`)
  }

  /* 10. Truncated legacy gist where the anonymous raw_url read succeeds
      (public gist): the full remote state is recovered and merged normally —
      no recovery warning, no data loss. */
  {
    const r = await runMockScenario(client, `
      window.__mock.mode = 'truncraw'
      window.__mock.log = []
      window.__mock.writes = []
      ${setTruncatedGist}
      ${setRawFullState}
    `, 'Synced ✓')
    const remoteMerged = (await client.evalJsAsync(getItemName('remote-item-x'))) === 'Remote Only Item'
    const parses = await client.evalJs(mockGistFileParses('pantry-sync.json'))
    const writes = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const last = writes[writes.length - 1]
    const noRecoveryWarn = !r.text.includes('re-pushed')
    const rawTried = (await client.evalJs(mockHasRawAttempt)) === 'true'
    const pass = r.ok && noRecoveryWarn && remoteMerged && parses === 'ok' && rawTried &&
      !!last && last.method === 'PATCH' && last.nulls.length === 0
    record('10. truncated gist + readable raw_url → full remote recovered and merged normally',
      pass,
      pass ? 'merge + clean push verified' :
      `r=${r.ok}(${r.why}); merged=${remoteMerged}; parses=${parses}; raw=${rawTried}; warn=${!noRecoveryWarn}`)
  }

  /* 11. Corrupt remote content (neither valid JSON nor a valid state):
      hard error, and NO push — a device that cannot read the remote must
      never overwrite it. */
  {
    const r = await runMockScenario(client, `
      window.__mock.mode = 'corrupt'
      window.__mock.log = []
      window.__mock.writes = []
      window.__mock.rawFull = null
      window.__mock.gist = { id: 'corrupt1234567890abcdef1234567890', files: {
        'pantry-sync.json': { filename: 'pantry-sync.json', content: '{ this is not valid json at all',
          truncated: false, raw_url: 'https://gist.githubusercontent.com/raw/pantry-sync.json' },
      } }
    `, 'is corrupt')
    const writes = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const rawTried = (await client.evalJs(mockHasRawAttempt)) === 'true'
    const localIntact = (await client.evalJsAsync(getItemName('remote-item-x'))) === 'Remote Only Item'
    const pass = r.ok && writes.length === 0 && !rawTried && localIntact
    record('11. corrupt remote content → hard error, no push, local data untouched',
      pass,
      pass ? 'guard verified' : `r=${r.ok}(${r.why}); writes=${writes.length}; raw=${rawTried}; intact=${localIntact}`)
  }

  /* 12. Shopping-list round-trip: rows seeded on this device (the exact shape
     ensureShoppingEntry writes) are pushed, then — after a local wipe that
     simulates the other device — pulled back, merged and applied, and visible
     through the same createdAt index the ShoppingList UI queries. This is the
     user-reported symptom: the phone's shopping list never appearing on the
     computer. It exercises the full path (gather → push → pull → merge →
     apply → UI index), not just the store. */
  {
    await client.evalJs(setGistId(''))
    await client.evalJs(dismissToasts)
    await client.evalJs(`(() => { const m = window.__mock; m.mode = 'chunk'; m.log = []; m.writes = []; m.gist = null; m.rawFull = null; return 'ok' })()`)
    // Drop the first-launch demo rows (seedIfEmpty planted Coffee Beans /
    // Sourdough Bread / Lemons with UUID ids) so the round-trip set is exactly
    // the rows seeded below. The demo rows round-trip fine, but they make
    // exact-match assertions nondeterministic; the seed never re-runs
    // (settings.seeded stays true), so the table is stable from here on.
    await client.evalJs(clearShopping)
    const now = Date.now()
    await client.evalJsAsync(seedShopping([
      { id: 'shop-phone-1', catalogId: null, name: 'Phone Milk', qty: 2, unit: 'L', iconId: 'box', tint: '', category: 'dairy', zoneId: 'pantry', checked: false, auto: false, createdAt: now },
      { id: 'shop-phone-2', catalogId: null, name: 'Phone Eggs', qty: 6, unit: 'pcs', iconId: 'box', tint: '', category: 'dairy', zoneId: 'pantry', checked: true, auto: false, createdAt: now - 60000, updatedAt: now - 30000 },
    ]))
    const rA = await runSyncScenario(client, 'chunk', 'Synced ✓')
    const pushedIds = await client.evalJs(gistFileShoppingIds('pantry-sync.json'))
    // Simulate the phone side wiping its list, then pull it back.
    await client.evalJs(dismissToasts)
    await client.evalJs(clearShopping)
    const rB = await runSyncScenario(client, 'chunk', 'Synced ✓')
    const idsBack = await client.evalJsAsync(shoppingIdsByCreatedAt)
    const countBack = await client.evalJsAsync(shoppingCount)
    const gistIds = await client.evalJs(gistFileShoppingIds('pantry-sync.json'))
    const pass = rA.ok && rB.ok && pushedIds === '["shop-phone-1","shop-phone-2"]' &&
      idsBack === '["shop-phone-1","shop-phone-2"]' && countBack === 2 &&
      gistIds === '["shop-phone-1","shop-phone-2"]'
    record('12. shopping rows round-trip push→pull→apply, visible via createdAt index',
      pass,
      pass ? '2 rows back in IDB + gist' :
      `rA=${rA.ok}(${rA.why}); rB=${rB.ok}(${rB.why}); pushed=${pushedIds}; ids=${idsBack}; count=${countBack}; gist=${gistIds}`)
  }

  /* 13. Mixed-layout gist — the cross-device bug class this fix closes: the
     gist holds chunk files AND a readable legacy pantry-sync.json, which is
     what a household with mixed app versions looks like (an older build can
     only write the single file). Both layouts must merge — every record from
     both — and the push must converge the gist to a single file, deleting
     the stale chunks in the same revision. The pre-fix code read only the
     chunks here and never looked at the legacy file; the next push deleted
     it, silently losing the old device's records. */
  {
    await client.evalJs(setGistId('mixed1234567890abcdef1234567890'))
    await client.evalJs(dismissToasts)
    const r = await runMockScenario(client, `
      window.__mock.mode = 'chunk'
      window.__mock.log = []
      window.__mock.writes = []
      window.__mock.rawFull = null
      ${setMixedLayoutGist}
    `, 'Synced ✓')
    const names = JSON.parse((await client.evalJs(mockGistNames)) || 'null')
    const writes = JSON.parse((await client.evalJs(mockWritesMeta)) || '[]')
    const last = writes[writes.length - 1] || {}
    const chunkItem = await client.evalJsAsync(getItemName('mixed-chunk-item-1'))
    const ids = await client.evalJsAsync(shoppingIdsByCreatedAt)
    const count = await client.evalJsAsync(shoppingCount)
    const gistIds = await client.evalJs(gistFileShoppingIds('pantry-sync.json'))
    const pass = r.ok &&
      Array.isArray(names) && names.length === 1 && names[0] === 'pantry-sync.json' &&
      last.method === 'PATCH' &&
      (last.nulls || []).includes('pantry-sync.000.json') &&
      (last.nulls || []).includes('pantry-sync.001.json') &&
      chunkItem === 'Mixed Chunk Item' &&
      ids === '["mixed-legacy-shop-1","shop-phone-1","shop-phone-2"]' &&
      count === 3 &&
      gistIds === '["mixed-legacy-shop-1","shop-phone-1","shop-phone-2"]'
    record('13. mixed-layout gist: chunks + legacy both merged; gist converges to one file',
      pass,
      pass ? 'both layouts merged; stale chunks deleted' :
      `r=${r.ok}(${r.why}); names=${JSON.stringify(names)}; last=${JSON.stringify(last)}; item=${chunkItem}; ids=${ids}; count=${count}; gist=${gistIds}`)
  }

  /* 14. Fine-grained token (github_pat_…) → exact pre-flight rejection with
      ZERO network calls. GitHub's token page defaults to fine-grained, so
      pasting one was the most common path into the old generic "invalid
      token" message; the app now names the problem before any fetch — and
      the same pre-flight guards the "Check token" button. */
  {
    await client.evalJs(dismissToasts)
    await client.evalJs(`(() => { const m = window.__mock; m.mode = 'ok'; m.log = []; m.authLog = []; return 'ok' })()`)
    const set = await client.evalJs(setToken('github_pat_11FAKE0123456789abcdefghijklmnopqrstuvwxyzABCD'))
    if (set !== 'set') throw new Error('token input not found: ' + set)
    await sleep(300)
    const clickRes = await client.evalJs(clickButton('Sync now'))
    if (clickRes !== 'clicked') throw new Error('Sync now not clickable: ' + clickRes)
    let syncMsg = false
    const t0 = Date.now()
    while (Date.now() - t0 < 15000) {
      if ((await client.evalJs(bodyText)).includes('fine-grained GitHub token')) { syncMsg = true; break }
      await sleep(300)
    }
    await waitSyncIdle(client)
    await client.evalJs(dismissToasts) // the sync toast must not fake the check result
    const clickCheck = await client.evalJs(clickButton('Check token'))
    let checkMsg = false
    const t1 = Date.now()
    while (Date.now() - t1 < 15000) {
      if ((await client.evalJs(bodyText)).includes('fine-grained GitHub token')) { checkMsg = true; break }
      await sleep(300)
    }
    const log = JSON.parse((await client.evalJs(mockLog)) || '[]')
    const authLog = JSON.parse((await client.evalJs(mockAuthLog)) || '[]')
    const pass = syncMsg && checkMsg && clickCheck === 'clicked' && log.length === 0 && authLog.length === 0
    record('14. fine-grained token (github_pat_) → pre-flight rejection, zero API calls',
      pass,
      pass ? 'sync + check-token both refused before any fetch' :
      `syncMsg=${syncMsg}; checkMsg=${checkMsg}(${clickCheck}); apiCalls=${log.length}; authCalls=${authLog.length}`)
  }

  /* 15. Wire-level token integrity: every api.github.com request a successful
      sync makes must carry the stored token verbatim — "Bearer <token>",
      trimmed, unencoded, identical on the /user check and the gist write.
      Guards against any future storage/serialization layer mangling the
      token between paste and header: GitHub answers a mangled token with the
      very 401 users see when their paste was wrong, so this is the wire-level
      proof that the app sends exactly what was stored. */
  {
    await client.evalJs(setToken('ghp_verifyFakeToken000')) // restore the classic token after 14
    await client.evalJs(setGistId('')) // force the create path (mode 'ok' has no gist-GET handler)
    await sleep(300)
    const r = await runSyncScenario(client, 'ok', 'Synced ✓')
    const authLog = JSON.parse((await client.evalJs(mockAuthLog)) || '[]')
    const expected = 'Bearer ghp_verifyFakeToken000'
    const allExact = authLog.length > 0 && authLog.every((e) => e.auth === expected)
    const sawUser = authLog.some((e) => e.u.endsWith('/user'))
    const sawGistWrite = authLog.some((e) => e.method !== 'GET' && e.u.includes('/gists'))
    record('15. every API request carries the stored token verbatim (Bearer …)',
      r.ok && allExact && sawUser && sawGistWrite,
      r.ok ? `n=${authLog.length}; exact=${allExact}; user=${sawUser}; write=${sawGistWrite}` : r.why)
  }
} catch (e) {
  record('harness', false, e.message)
} finally {
  client.close()
  A.chrome.kill()
  await sleep(600)
  rmSync(A.profile, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.pass)
console.log(`\n===== ${results.length - failed.length}/${results.length} checks passed =====`)
process.exit(failed.length ? 1 : 0)
