// Targeted interaction tests via CDP: receipt manual flow, shelf delete fix,
// nested-modal Escape, barcode-only identify, inventory filters.
// Usage: node scripts/verify-interactions.mjs   (expects vite preview on :4173)
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PORT = process.env.CDP_PORT || '9223'
const BASE = 'http://localhost:4173'
const { spawn } = await import('node:child_process')
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = mkdtempSync(join(tmpdir(), 'pantry-cdp2-'))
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

const target = await getTarget()
const ws = new WebSocket(target.webSocketDebuggerUrl)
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

// ── helpers ─────────────────────────────────────────────────────────────
const safeEv = async (expression) => {
  try { return await ev(expression) } catch { return null }
}
const bodyText = async () => (await safeEv('document.body.innerText')) || ''
const clickText = (text) => safeEv(`(() => {
  const els = [...document.querySelectorAll('button, a')];
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}));
  if (el) { el.click(); return true }
  return false
})()`)
const setInput = (selector, value) => safeEv(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
// inputs scoped to the topmost modal (page inputs come first in DOM order)
const setModalField = (n, value) => safeEv(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1]
  if (!modal) return false
  const els = [...modal.querySelectorAll('input.field')]
  const el = els[${n}]
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const setModalNumber = (n, value) => safeEv(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1]
  if (!modal) return false
  const els = [...modal.querySelectorAll('input[type=number]')]
  const el = els[${n}]
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const pressEscape = () => safeEv(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
const nav = async (hash) => {
  await send('Page.navigate', { url: `${BASE}/#${hash}` })
  await sleep(3200)
}
const idb = async (store, all = true) => {
  const method = all ? 'getAll' : 'count'
  const expr = [
    'new Promise((res, rej) => {',
    '  const req = indexedDB.open("PantryDB")',
    '  req.onsuccess = () => {',
    '    const tx = req.result.transaction(' + JSON.stringify(store) + ', "readonly")',
    '    const r = tx.objectStore(' + JSON.stringify(store) + ').' + method + '()',
    '    r.onsuccess = () => res(r.result)',
    '  }',
    '  req.onerror = () => rej(new Error("db open failed"))',
    '})',
  ].join('\n')
  return await safeEv(expr)
}

// ═══ TEST 1: receipt manual flow → stock + history ═══
await nav('/shopping')
let ok = await clickText('Scan receipt')
await sleep(600)
ok = (await clickText('Type items')) && ok
await sleep(600)
await setModalField(0, 'Oat Milk')
await setModalNumber(0, '2')
await sleep(200)
await clickText('Add 1 to stock')
await sleep(900)

const items = await idb('items')
const oat = items.find((i) => i.name === 'Oat Milk')
pass('receipt: item added to stock', Boolean(oat), oat ? `qty=${oat.qty} unit=${oat.unit}` : 'not found')
const receipts = await idb('receipts')
pass('receipt: history record saved', receipts.length === 1, `${receipts.length} record(s)`)
await nav('/shopping')
let text = await bodyText()
// history row shows store name + line count (not item names)
pass('receipt: visible in Recent receipts', text.includes('RECENT RECEIPTS') && text.includes('1 items'))
await nav('/inventory')
text = await bodyText()
pass('receipt: item visible in Stock', text.includes('Oat Milk'))

// ═══ TEST 2: shelf delete (was a DexieError crash) ═══
await nav('/settings')
await clickText('Zones')
await sleep(600)
await clickText('Shelves (0)') // first zone (Fridge)
await sleep(400)
await setInput('input[placeholder="e.g. Fridge Door"]', 'Test Shelf')
await ev(`(() => {
  const el = document.querySelector('input[placeholder="e.g. Fridge Door"]')
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  return true
})()`)
await sleep(600)
let shelves = await idb('shelves')
pass('shelf: created', shelves.some((s) => s.name === 'Test Shelf'), `${shelves.length} shelf(s)`)
const shelfId = shelves.find((s) => s.name === 'Test Shelf')?.id
await clickText('remove')
await sleep(700)
shelves = await idb('shelves')
pass('shelf: delete did not crash', !exceptions.some((e) => /shelfId|DexieError/i.test(e)), exceptions.filter((e) => /shelfId|DexieError/i.test(e))[0] || 'no shelf errors')
pass('shelf: actually removed', !shelves.some((s) => s.id === shelfId))
const toms = await idb('tombstones')
pass('shelf: tombstone written', toms.some((t) => t.coll === 'shelves' && t.id === shelfId))

// ═══ TEST 3: Escape closes only the topmost modal ═══
await nav('/')
await clickText('Add item')
await sleep(600)
await ev(`(() => {
  const el = document.querySelector('button[title="Change icon"]')
  if (el) { el.click(); return true }
  return false
})()`)
await sleep(600)
text = await bodyText()
const pickerOpen = text.includes('Pick an icon')
await pressEscape()
await sleep(500)
text = await bodyText()
pass('escape: picker closed, form stayed', pickerOpen && text.includes('Display name') && !text.includes('Pick an icon'))
await pressEscape()
await sleep(500)
text = await bodyText()
pass('escape: second Escape closed the form', !text.includes('Display name'))

// ═══ TEST 4: barcode-only identify (no photo) ═══
await nav('/')
await clickText('Snap')
await sleep(600)
await setInput('input[placeholder="Type or scan (optional)"]', '1234567890123')
await sleep(300)
await clickText('Identify by barcode')
// catalog (miss) + Open Food Facts network round-trip (up to 8s timeout).
// Success = confirm form (OFF match) OR friendly not-found — either proves
// the pipeline ran without a photo.
let barcodeOk = false
for (let i = 0; i < 10; i++) {
  await sleep(1500)
  text = await bodyText()
  if (text.includes('Confirm product') || text.includes('No match for barcode')) { barcodeOk = true; break }
}
pass('barcode-only: pipeline ran without photo', barcodeOk,
  text.includes('Confirm product') ? 'OFF match → confirm form' : (text.includes('No match for barcode') ? 'friendly not-found shown' : 'no progress'))

// ═══ TEST 5: inventory status filter ═══
await nav('/inventory')
text = await bodyText()
const oatBefore = text.includes('Oat Milk')
await clickText('Out')
await sleep(700)
text = await bodyText()
// Oat Milk has qty 2 → must be hidden by the "Out" filter; no seed item has qty 0
pass('filter: "Out" chip hides in-stock items', oatBefore && !text.includes('Oat Milk'), `before=${oatBefore} after=${text.includes('Oat Milk')}`)
pass('filter: empty state shown', text.includes('Nothing here yet'))
await clickText('In stock')
await sleep(700)
text = await bodyText()
pass('filter: "In stock" chip shows items', text.includes('Oat Milk'))

// ═══ TEST 6: imperial display (was dead code) ═══
await nav('/settings')
await clickText('Preferences')
await sleep(500)
await clickText('Imperial (oz, lb, fl oz)')
await sleep(500)
await nav('/inventory')
text = await bodyText()
// seed has kg items (Basmati Rice 1 kg → 2.2 lb, Dried Lentils, Frozen Peas)
pass('imperial: converted labels shown', text.includes('lb'), text.match(/\d+(\.\d+)? lb/)?.[0] || 'no lb found')
await nav('/settings')
await clickText('Preferences')
await sleep(400)
await clickText('Metric (g, kg, mL, L)')

console.log('\n===== EXCEPTIONS =====')
console.log(exceptions.slice(0, 10).join('\n') || '(none)')

ws.close()
chrome.kill()
process.exit(results.every((r) => r.ok) && exceptions.length === 0 ? 0 : 1)
