// Feature screenshots: dashboard tiles, inventory filters, receipt confirm flow.
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PORT = '9227'
const BASE = 'http://localhost:4173'
const OUT = 'docs-shots'
const { spawn } = await import('node:child_process')
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

mkdirSync(OUT, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'pantry-shot2-'))
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function getTarget() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page
    } catch { /* not up */ }
    await sleep(200)
  }
  throw new Error('no devtools')
}
const target = await getTarget()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) }
}
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id
  pending.set(mid, res)
  ws.send(JSON.stringify({ id: mid, method, params }))
})
const ev = (expression) =>
  send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then((r) => r?.result?.value)

await send('Runtime.enable')
await send('Page.enable')

const shot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(OUT, name), Buffer.from(s.data, 'base64'))
  console.log('wrote', name)
}
const clickText = (text) => ev(`(() => {
  const els = [...document.querySelectorAll('button, a')];
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}));
  if (el) { el.click(); return true }
  return false
})()`)
// name inputs only — qty/price inputs also carry the .field class
const setField = (n, value) => ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1] || document
  const els = [...modal.querySelectorAll('input[placeholder="Product name"]')]
  const el = els[${n}]
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const setNumber = (n, value) => ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1] || document
  const els = [...modal.querySelectorAll('input[type=number]')]
  const el = els[${n}]
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const setSelect = (n, value) => ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1] || document
  const els = [...modal.querySelectorAll('select')]
  const el = els[${n}]
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

// ── 1. Dashboard (mobile) with the new Receipt tile ──
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.navigate', { url: `${BASE}/#/` })
await sleep(4000)
await shot('dashboard.png')

// ── 2. Inventory (desktop) with status chips + sort ──
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: `${BASE}/#/inventory` })
await sleep(4000)
await shot('inventory.png')

// ── 3. Receipt confirm flow (mobile), staged manual lines ──
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.navigate', { url: `${BASE}/#/shopping` })
await sleep(4000)
await clickText('Scan receipt')
await sleep(600)
await clickText('Type items')
await sleep(600)
// line 1
await setField(0, 'Whole Milk')
await setNumber(0, '1')
await setSelect(0, 'L')
await ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const m = modals[modals.length - 1]
  const els = [...m.querySelectorAll('input[type=number]')]
  const el = els[1]
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, '2.5')
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
// add two more lines
await clickText('Add line')
await sleep(300)
await clickText('Add line')
await sleep(300)
// line 2 (number inputs: line1-qty=0, line1-price=1, line2-qty=2, line2-price=3, …)
await setField(1, 'Bananas')
await setNumber(2, '6')
await ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const m = modals[modals.length - 1]
  const els = [...m.querySelectorAll('input[type=number]')]
  const el = els[3]
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, '0.8')
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
// line 3
await setField(2, 'Sourdough Bread')
await setNumber(4, '1')
await ev(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const m = modals[modals.length - 1]
  const els = [...m.querySelectorAll('input[type=number]')]
  const el = els[5]
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, '4.2')
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await sleep(500)
await shot('receipt-flow.png')

ws.close()
chrome.kill()
process.exit(0)
