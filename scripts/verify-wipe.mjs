// Danger-zone wipe correctness via CDP:
//   1. single tab — wipe deletes the DB and the reloaded app stays EMPTY
//      (no first-run re-seed), with the out-of-band flag set;
//   2. multi tab — a second tab holding PantryDB blocks the delete; the UI
//      says "Wipe queued", and once that tab closes the wipe completes and
//      the waiting page still comes up empty.
// Usage: node scripts/verify-wipe.mjs   (expects vite preview on :4173)
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PORT = process.env.CDP_PORT || '9230'
const BASE = 'http://localhost:4173'
const { spawn } = await import('node:child_process')
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = mkdtempSync(join(tmpdir(), 'pantry-wipe-'))
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const pass = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

async function getTarget() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page
    } catch { /* not up yet */ }
    await sleep(200)
  }
  throw new Error('Chrome DevTools never came up')
}

function connect(wsUrl) {
  return (async () => {
    const ws = new WebSocket(wsUrl)
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
    let id = 0
    const pending = new Map()
    const exceptions = []
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) }
      if (m.method === 'Runtime.exceptionThrown') {
        exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'unknown')
      }
    }
    const send = (method, params = {}) => new Promise((res) => {
      const mid = ++id
      pending.set(mid, res)
      ws.send(JSON.stringify({ id: mid, method, params }))
    })
    const ev = (expression) =>
      send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then((r) => {
        if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval failed')
        return r?.result?.value
      })
    await send('Runtime.enable')
    await send('Page.enable')
    return { ws, send, ev, exceptions }
  })()
}

// Count PantryDB items by opening the DB directly from the page (the app's
// own `db` is module-scoped, not global). Returns a number, or a diagnostic
// string when the open is blocked / fails.
const probeCount = `new Promise((resolve) => {
  let done = false
  const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v) } }
  const t = setTimeout(() => finish('timeout'), 4000)
  try {
    const req = indexedDB.open('PantryDB')
    req.onsuccess = () => {
      const d = req.result
      try {
        const c = d.transaction('items').objectStore('items').count()
        c.onsuccess = () => { d.close(); finish(c.result) }
        c.onerror = () => { d.close(); finish('tx-error') }
      } catch (e) { d.close(); finish('tx-throw: ' + e.message) }
    }
    req.onerror = () => finish('open-error: ' + (req.error ? req.error.message : '?'))
    req.onblocked = () => finish('blocked')
  } catch (e) { finish('throw: ' + e.message) }
})`

const clickText = (c) => (expression) => c.ev(`(() => {
  const els = [...document.querySelectorAll('button, a')];
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes(${JSON.stringify(expression)}));
  if (el) { el.click(); return true }
  return false
})()`)

const target1 = await getTarget()
const c1 = await connect(target1.webSocketDebuggerUrl)
const { send, ev } = c1
const bodyText = async (c = c1) => {
  try { return (await c.ev('document.body.innerText')) || '' } catch { return '' }
}

try {
  /* ── 1. single-tab wipe ─────────────────────────────────────────────── */
  await send('Page.navigate', { url: `${BASE}/#/settings` })
  await sleep(3500) // mount + first-run seed
  const seededCount = await ev(probeCount)
  pass('setup: app seeds items on first run', typeof seededCount === 'number' && seededCount > 0, `items=${seededCount}`)

  const tabClicked = await clickText(c1)('Data')
  await sleep(400)
  const wipeClicked = await clickText(c1)('Delete all local data')
  pass('wipe: Data tab + Danger-zone button clickable', tabClicked === true && wipeClicked === true)

  // The button now opens an in-app confirmation Modal (no more window.confirm).
  await sleep(400)
  const modalConfirm = await clickText(c1)('Yes, wipe all data')
  pass('wipe: confirmation Modal confirm clickable', modalConfirm === true)

  await sleep(500) // delete completes fast in a single tab; toast before reload
  const toastText = await bodyText()
  pass('wipe: success toast shown before reload', toastText.includes('All data deleted'), toastText.includes('All data deleted') ? '' : 'toast text not found')

  await sleep(4500) // reload at +1.2s, then new page mounts
  const flag = await ev(`localStorage.getItem('pantry:wiped')`)
  pass('wipe: out-of-band flag set', flag === '1', `flag=${JSON.stringify(flag)}`)
  const afterCount = await ev(probeCount)
  pass('wipe: DB empty after reload (no re-seed)', afterCount === 0, `items=${afterCount}`)

  await send('Page.navigate', { url: `${BASE}/#/` })
  await sleep(2500)
  const invText = await bodyText()
  pass('wipe: inventory UI shows no seeded products', !invText.includes('Bananas'), `${invText.length} chars`)

  /* ── 2. multi-tab wipe (blocked delete) ─────────────────────────────── */
  // Reset: drop the flag and force a FULL reload (a hash-only navigate is a
  // same-document change — main.jsx would never re-run) so the app re-seeds.
  await ev(`localStorage.removeItem('pantry:wiped')`)
  await send('Page.navigate', { url: 'about:blank' })
  await sleep(300)
  await send('Page.navigate', { url: `${BASE}/#/settings` })
  await sleep(3500)
  const reseeded = await ev(probeCount)
  pass('setup: flag removed → app re-seeds', typeof reseeded === 'number' && reseeded > 0, `items=${reseeded}`)

  // Second tab on the same origin. NOTE: Dexie releases IDB connections when
  // idle, so an idle app tab alone will NOT block a delete (verified
  // empirically — the delete succeeds in ~2ms). Hold a RAW connection open in
  // tab 2 to stand in for any window genuinely holding PantryDB (mid-sync
  // write, older app version, import in progress) — the real blocked case.
  // /json/new may ignore its url param (newer Chrome), so navigate explicitly.
  const newRes = await fetch(`http://127.0.0.1:${PORT}/json/new?url=about:blank`, { method: 'PUT' }).catch(() => null)
  const newTab = newRes && newRes.ok ? await newRes.json() : await (await fetch(`http://127.0.0.1:${PORT}/json/new?url=about:blank`)).json()
  const c2 = await connect(newTab.webSocketDebuggerUrl)
  await c2.send('Page.navigate', { url: `${BASE}/#/` })
  await sleep(3500) // let tab 2's app load
  const holdRes = await c2.ev(`new Promise((resolve) => {
    const req = indexedDB.open('PantryDB')
    req.onsuccess = () => { window.__hold = req.result; resolve('held') }
    req.onerror = () => resolve('error: ' + (req.error && req.error.message))
    req.onblocked = () => resolve('blocked')
    setTimeout(() => resolve('timeout'), 4000)
  })`)
  pass('setup: tab 2 holds PantryDB open', holdRes === 'held', holdRes)

  await clickText(c1)('Data')
  await sleep(400)
  await clickText(c1)('Delete all local data')
  await sleep(400)
  await clickText(c1)('Yes, wipe all data') // in-app Modal confirm

  await sleep(600) // onblocked fires quickly; toast before the 1.2s reload
  const blockedToast = await bodyText()
  pass('multi-tab: "Wipe queued" toast while another tab holds the DB', blockedToast.includes('Wipe queued'), blockedToast.includes('Wipe queued') ? '' : 'toast text not found')

  await sleep(1600) // tab 1 reloads; its open queues behind the pending delete
  const stillBlocked = await ev(probeCount)
  pass('multi-tab: delete stays blocked while tab 2 is open', stillBlocked === 'blocked' || stillBlocked === 'timeout', `probe=${stillBlocked}`)

  // Close tab 2 → its connection drops → delete completes → tab 1's open proceeds.
  await fetch(`http://127.0.0.1:${PORT}/json/close/${newTab.id}`).catch(() => {})
  c2.ws.close()
  await sleep(4000)
  const flag2 = await ev(`localStorage.getItem('pantry:wiped')`)
  pass('multi-tab: flag survives the blocked path', flag2 === '1', `flag=${JSON.stringify(flag2)}`)
  const finalCount = await ev(probeCount)
  pass('multi-tab: wipe completes once blocking tab closes (no re-seed)', finalCount === 0, `items=${finalCount}`)

  const exc = [...c1.exceptions, ...c2.exceptions]
  pass('no page exceptions during either flow', exc.length === 0, exc.slice(0, 3).join(' | '))
} finally {
  chrome.kill()
}

const fails = results.filter((r) => !r.ok)
console.log(`\n===== ${results.length - fails.length}/${results.length} checks passed =====`)
process.exit(fails.length ? 1 : 0)