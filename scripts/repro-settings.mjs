// Repro + verification for the "Settings stuck loading" bug (hangs after a
// GitHub token is entered; AI tab appears stuck alongside it).
//
//   node scripts/repro-settings.mjs        (needs vite preview on :4173)
//
// Assertions describe the FIXED behaviour. On the buggy build checks 2 and 4a
// fail by hanging / staying silent — which is exactly the reported bug:
//
//  1.  Settings page renders its tabs (no eternal "Loading…").
//  2.  "Sync now" with api.github.com blackholed (CDP Fetch hold) must
//      recover with an error toast instead of sticking on "Syncing (…)"
//      forever — gh() had no timeout/abort.
//  3.  AI tab "Test connection" / "Test key" must clear their spinners
//      (regression guard: they must never stick, before or after the fix).
//  4a. A second window holding the OLD database version (v4) blocks the
//      app's v5 open: the app must surface a storage notice instead of
//      silent "Loading…" forever.
//  4b. The app recovers once the blocking window closes.

import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const BASE = process.env.BASE_URL || 'http://localhost:4173'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const results = []
const record = (name, pass, detail = '') => {
  results.push({ name, pass })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
}

/* ---------- CDP plumbing (same pattern as scripts/verify-dom.mjs) ---------- */

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  const handlers = []
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
    for (const h of handlers) h(m)
  }
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id
    pending.set(mid, res)
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
  const onEvent = (fn) => handlers.push(fn)
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.error) throw new Error(r.error.message)
    return r.result?.result?.value
  }
  return { send, onEvent, evalJs, close: () => ws.close() }
}

async function launchChrome(port) {
  const profile = mkdtempSync(join(tmpdir(), 'pantry-repro-'))
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`,
    'about:blank',
  ], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return { chrome, profile, target: page }
    } catch { /* not up yet */ }
    await sleep(200)
  }
  chrome.kill()
  throw new Error('Chrome DevTools never came up')
}

// Creates a blank tab; the caller navigates it (Page.navigate keeps the
// hash route intact, unlike a url= query parameter).
async function newTab(port) {
  let res = await fetch(`http://127.0.0.1:${port}/json/new?url=about:blank`, { method: 'PUT' }).catch(() => null)
  if (!res || !res.ok) res = await fetch(`http://127.0.0.1:${port}/json/new?url=about:blank`)
  return res.json()
}

/* ---------- in-page helpers ---------- */

const clickButton = (label) => `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().includes(${JSON.stringify(label)}))
  if (!b) return 'NOT FOUND'
  if (b.disabled) return 'DISABLED'
  b.click()
  return 'clicked'
})()`

const buttonState = (label) => `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().includes(${JSON.stringify(label)}))
  if (!b) return null
  return { disabled: b.disabled, spinning: !!b.querySelector('.animate-spin'), text: b.textContent.trim() }
})()`

const setToken = `(() => {
  const inp = [...document.querySelectorAll('input')].find(i => (i.placeholder || '').startsWith('ghp_'))
  if (!inp) return 'NOT FOUND'
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  set.call(inp, 'ghp_reproFakeToken000')
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  return 'set'
})()`

const bodyText = 'document.body.innerText'
const noticeVisible = '!!document.getElementById("storage-notice")'
// The sync button is the only one whose text is "Sync now" / "Syncing (…)" —
// matching on "Sync" alone would hit the "Sync & Backup" tab button first.
const syncState = `(() => {
  const b = [...document.querySelectorAll('button')].find(x => /Sync now|Syncing \\(/.test(x.textContent))
  if (!b) return null
  return { disabled: b.disabled, spinning: !!b.querySelector('.animate-spin'), text: b.textContent.trim() }
})()`

/* ---------- run ---------- */

const A = await launchChrome(9241) // main app instance
const client = await connect(A.target.webSocketDebuggerUrl)
await client.send('Runtime.enable')
await client.send('Page.enable')

try {
  /* 1. Settings page renders */
  await client.send('Page.navigate', { url: BASE + '/#/settings' })
  await sleep(3500)
  const text1 = await client.evalJs(bodyText)
  record('1. settings page renders tabs',
    !text1.includes('Loading…') && text1.includes('AI & Connection') && text1.includes('Sync & Backup'),
    text1.includes('Loading…') ? 'stuck on "Loading…"' : 'tabs present')

  /* 2. Sync now with api.github.com blackholed must recover */
  console.log('  … test 2: blackholing api.github.com and clicking "Sync now"')
  await client.evalJs(clickButton('Sync & Backup'))
  await sleep(600)
  console.log('  … test 2: token input →', await client.evalJs(setToken))
  await sleep(500) // let React re-render so the button enables
  // Hold every api.github.com request forever (never fulfill/fail): simulates
  // a firewall blackhole / stalled proxy — the real-world hang scenario.
  await client.send('Fetch.enable', { patterns: [{ urlPattern: '*://api.github.com/*', requestStage: 'Request' }] })
  client.onEvent((m) => { /* Fetch.requestPaused: deliberately not answered */ })
  console.log('  … test 2: clicking "Sync now" →', await client.evalJs(clickButton('Sync now')))
  const t0 = Date.now()
  let last = '', recovered = false
  while (Date.now() - t0 < 55000) {
    await sleep(2000)
    const st = await client.evalJs(syncState)
    last = st ? st.text : '(gone)'
    if (st && /Sync now/.test(st.text) && !st.disabled && !st.spinning) { recovered = true; break }
  }
  const secs = Math.round((Date.now() - t0) / 1000)
  if (recovered) {
    const toastShown = (await client.evalJs(bodyText)).includes('Sync failed')
    record('2. hung sync recovers with an error (not stuck forever)', true, `recovered after ~${secs}s, error toast ${toastShown ? 'shown' : 'NOT SHOWN'}`)
  } else {
    record('2. hung sync recovers with an error (not stuck forever)', false, `still stuck on "${last}" after 55s — fetch has no timeout`)
  }
  await client.send('Fetch.disable').catch(() => {})
  await client.send('Page.navigate', { url: BASE + '/#/settings' })
  await sleep(3500)

  /* 3. AI tab test buttons must clear their spinners */
  await client.evalJs(clickButton('AI & Connection'))
  await sleep(600)
  for (const label of ['Test connection', 'Test key']) {
    const clickRes = await client.evalJs(clickButton(label))
    if (clickRes !== 'clicked') {
      record(`3. "${label}" spinner clears`, false, `button not clickable: ${clickRes}`)
      continue
    }
    await sleep(400)
    let settled = false
    const t3 = Date.now()
    while (Date.now() - t3 < 20000) {
      await sleep(1000)
      const st = await client.evalJs(buttonState(label))
      if (st && !st.disabled && !st.spinning) { settled = true; break }
    }
    record(`3. "${label}" spinner clears`, settled,
      settled ? `settled after ~${Math.round((Date.now() - t3) / 1000)}s` : 'spinner stuck for 20s')
  }

  /* 4. Blocked DB open: another window holding v4 must not mean silent hang */
  console.log('  … test 4: fresh Chrome, one window holding PantryDB v4, one running the app (v5)')
  const holdPath = resolve('dist/hold-v4.html')
  // A realistic "old window": a v4 PantryDB WITH the full v1–v4 schema (what
  // the app itself created), held open. An empty v4 DB would crash the v5
  // upgrade on its missing stores — measuring an artifact, not recovery.
  writeFileSync(holdPath, `<!doctype html><html><head><meta charset="utf-8"><title>hold v4</title></head><body>
<script>
  var SCHEMA = {
    zones: ['id', ['order']],
    shelves: ['id', ['zoneId', 'order']],
    catalog: ['id', ['barcode', 'name', 'updatedAt', 'lastUsed']],
    items: ['id', ['catalogId', 'zoneId', 'expiryDate', 'updatedAt']],
    shopping: ['id', ['catalogId', 'checked', 'createdAt']],
    settings: ['key'],
    tombstones: ['id', ['coll', 'at']],
    receipts: ['id', ['createdAt']]
  };
  var req = indexedDB.open('PantryDB', 4);
  req.onupgradeneeded = function () {
    var idb = req.result;
    Object.keys(SCHEMA).forEach(function (name) {
      var spec = SCHEMA[name];
      if (!idb.objectStoreNames.contains(name)) {
        // autoIncrement MUST be false: the app's real stores were created by
        // Dexie, which parses a bare \`id\` primary key as auto=false. A true
        // autoIncrement here makes Dexie's schema diff flag "recreate" and the
        // v5 upgrade dies with "Not yet support for changing primary key" —
        // measuring a synthetic artifact, not the real blocked-open recovery.
        var store = idb.createObjectStore(name, { keyPath: spec[0], autoIncrement: false });
        (spec[1] || []).forEach(function (ix) { store.createIndex(ix, ix, { unique: false }); });
      }
    });
  };
  req.onsuccess = function () { window.__held = true; };
  req.onblocked = function () { window.__blocked = true; };
</script></body></html>`)
  const served = await fetch(BASE + '/hold-v4.html').then((r) => r.ok).catch(() => false)
  if (!served) throw new Error('dist/hold-v4.html not served by preview — is vite preview running?')

  const B = await launchChrome(9242)
  const tabA = await newTab(9242)
  const cA = await connect(tabA.webSocketDebuggerUrl)
  await cA.send('Page.enable')
  await cA.send('Page.navigate', { url: BASE + '/hold-v4.html' })
  let held = false
  for (let i = 0; i < 25; i++) {
    await sleep(200)
    if (await cA.evalJs('window.__held === true')) { held = true; break }
  }
  record('4-prep. v4 holder connection established', held)

  const tabB = await newTab(9242)
  const cB = await connect(tabB.webSocketDebuggerUrl)
  await cB.send('Runtime.enable')
  await cB.send('Page.enable')
  await cB.send('Page.navigate', { url: BASE + '/#/settings' })
  await sleep(18000) // blocked open: watchdog (15s) must have fired by now
  const textB = await cB.evalJs(bodyText)
  const notice = await cB.evalJs(noticeVisible)
  record('4a. blocked DB open surfaces a storage notice (not silent "Loading…")',
    notice, notice ? 'notice visible' : `no notice; page shows ${textB.includes('Loading…') ? '"Loading…"' : 'unexpected content'}`)

  // Close the blocker → the app's open should proceed and the page recover.
  // Instrument: capture tab B's console (the app console.warns on open
  // failure) and log the close response so a silent close failure is visible.
  const logsB = []
  cB.onEvent((m) => {
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')
      logsB.push('console.' + m.params.type + ': ' + txt)
    }
    if (m.method === 'Runtime.exceptionThrown') {
      logsB.push('EXCEPTION: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '?'))
    }
  })
  const closeRes = await fetch(`http://127.0.0.1:9242/json/close/${tabA.targetId ?? tabA.id}`)
  const closeBody = await closeRes.text().catch(() => '')
  console.log(`  … 4b: close tabA → HTTP ${closeRes.status} ${closeBody.slice(0, 60)}`)
  cA.close() // ws.close() returns undefined — no .catch here
  let recovered4b = false
  for (let i = 0; i < 12; i++) {
    await sleep(2000)
    const t = await cB.evalJs(bodyText)
    if (t && !t.includes('Loading…')) { recovered4b = true; break }
  }
  const noticeGone = !(await cB.evalJs(noticeVisible))
  if (logsB.length) console.log('  … tabB console: ' + logsB.slice(0, 8).join(' | ').slice(0, 600))
  record('4b. app recovers once the blocking window closes',
    recovered4b && noticeGone,
    recovered4b ? (noticeGone ? 'recovered, notice cleared' : 'recovered but notice still up') : 'still stuck on "Loading…" after 24s')
  cB.close()

  B.chrome.kill()
  await sleep(600)
  rmSync(B.profile, { recursive: true, force: true })
} catch (e) {
  record('harness', false, e.message)
} finally {
  rmSync(resolve('dist/hold-v4.html'), { force: true })
  client.close()
  A.chrome.kill()
  await sleep(600)
  rmSync(A.profile, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.pass)
console.log(`\n===== ${results.length - failed.length}/${results.length} checks passed =====`)
process.exit(failed.length ? 1 : 0)
