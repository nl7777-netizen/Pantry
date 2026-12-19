// Targeted interaction tests via CDP: receipt manual flow, 3-zone UI,
// nested-modal Escape, barcode-only identify, inventory filters,
// quick-pick ranking + keyboard selection, shopping add vs corrupt rows.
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

// ═══ TEST 2: 3-zone simplification (zones fixed, shelves gone) ═══
const zones = await idb('zones')
pass('zones: exactly 3 canonical zones', zones.length === 3 && ['fridge', 'freezer', 'pantry'].every((z) => zones.some((x) => x.id === z)), zones.map((z) => z.id).join(','))
const shelves = await idb('shelves')
pass('shelves: store empty', shelves.length === 0, `${shelves.length} shelf(s)`)
await nav('/settings')
const stext = await bodyText()
pass('settings: Zones tab removed', !stext.includes('Zones'))
await nav('/inventory')
const itext = await bodyText()
pass('stock: Fridge/Freezer/Pantry chips shown', itext.includes('Fridge (') && itext.includes('Freezer (') && itext.includes('Pantry ('))
pass('stock: no Rack/Counter chips', !itext.includes('Rack') && !itext.includes('Counter'))

// ═══ TEST 3: Escape closes only the topmost modal ═══
await nav('/')
await clickText('Add')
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
await ev(`(() => {
  const el = document.querySelector('button[title="Snap & Identify"]')
  if (el) { el.click(); return true }
  return false
})()`)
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

// ═══ TEST 5: inventory status + zone filters ═══
await nav('/inventory')
text = await bodyText()
const oatBefore = text.includes('Oat Milk')
await clickText('Out')
await sleep(700)
text = await bodyText()
// Oat Milk has qty 2 → must be hidden by the "Out" filter; no seed item has qty 0
pass('filter: "Out" chip hides in-stock items', oatBefore && !text.includes('Oat Milk'), `before=${oatBefore} after=${text.includes('Oat Milk')}`)
pass('filter: empty state shown', text.includes('Nothing here yet'))
// status chips are toggle-style (no "All" chip since ef410e4): clicking the
// active chip again clears the filter
await clickText('Out')
await sleep(700)
text = await bodyText()
pass('filter: toggling "Out" off restores items', text.includes('Oat Milk'))
// Expiring filter: seed Tomatoes are expired (-2 days), Basmati Rice is 300 days out
await clickText('Expiring')
await sleep(700)
text = await bodyText()
pass('filter: "Expiring" shows expired Tomatoes, hides fresh Basmati', text.includes('Tomatoes') && !text.includes('Basmati Rice'))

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

// ═══ TEST 7: quick-pick ranks close spellings + Enter picks the top match ═══
await nav('/inventory')
await clickText('Add')
await sleep(600)
const setQuickPick = (v) => safeEv(`(() => {
  const el = [...document.querySelectorAll('input')].find((i) => i.placeholder.includes('Quick-pick'))
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
  setter.call(el, ${JSON.stringify(v)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await setQuickPick('milnk')
await sleep(600)
text = await bodyText()
pass('quick-pick: close spelling "milnk" finds Milk', text.includes('Full Cream Milk') || text.includes('Oat Milk'),
  text.includes('Milk') ? 'typo tolerated' : 'no Milk row')
const enterPick = await safeEv(`(() => {
  const el = [...document.querySelectorAll('input')].find((i) => i.placeholder.includes('Quick-pick'))
  if (!el) return false
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  return true
})()`)
await sleep(400)
const nameVal = await safeEv(`(() => {
  const el = [...document.querySelectorAll('input')].find((i) => i.placeholder.includes('Chicken breast'))
  return el ? el.value : null
})()`)
pass('quick-pick: Enter picks the highlighted match', enterPick && /Milk/.test(nameVal || ''), `name="${nameVal}"`)
await pressEscape()
await sleep(400)

// ═══ TEST 8: clear pantry & shopping list (Settings → Data, with warning) ═══
const clickModalButton = (label) => safeEv(`(() => {
  const modals = [...document.querySelectorAll('div.fixed.inset-0')]
  const modal = modals[modals.length - 1]
  if (!modal) return false
  const els = [...modal.querySelectorAll('button')]
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes(${JSON.stringify(label)}))
  if (!el || el.disabled) return false
  el.click()
  return true
})()`)
const clickClearButton = () => safeEv(`(() => {
  const els = [...document.querySelectorAll('button')]
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes('Clear pantry & shopping list'))
  if (!el || el.disabled) return false
  el.click()
  return true
})()`)
await nav('/settings')
await clickText('Data')
await sleep(600)
const before = {
  items: (await idb('items'))?.length ?? -1,
  shopping: (await idb('shopping'))?.length ?? -1,
  catalog: (await idb('catalog'))?.length ?? -1,
}
const pressed = await clickClearButton()
await sleep(600)
text = await bodyText()
const warned = text.includes('This cannot be undone') && text.includes('Clear pantry & shopping list?')
pass('clear: button press shows a warning modal', pressed === true && warned,
  pressed === false ? 'button missing/disabled' : (warned ? 'warning shown' : 'no warning text'))
// Cancel must dismiss the warning and keep every row
await clickModalButton('Cancel')
await sleep(500)
text = await bodyText()
const afterCancel = (await idb('items'))?.length ?? -1
pass('clear: Cancel keeps all data', !text.includes('This cannot be undone') && afterCancel === before.items,
  `items ${before.items} → ${afterCancel}`)
// Confirm for real: items + shopping emptied, catalog kept, tombstones written
await clickClearButton()
await sleep(500)
const confirmed = await clickModalButton('Yes, clear')
await sleep(1000)
const after = {
  items: (await idb('items'))?.length ?? -1,
  shopping: (await idb('shopping'))?.length ?? -1,
  catalog: (await idb('catalog'))?.length ?? -1,
  tombstones: (await idb('tombstones'))?.length ?? -1,
}
pass('clear: confirm empties stock + shopping list',
  confirmed === true && after.items === 0 && after.shopping === 0, JSON.stringify(after))
pass('clear: catalog kept + deletions tombstoned',
  after.catalog === before.catalog && after.tombstones >= before.items + before.shopping,
  `catalog ${before.catalog} → ${after.catalog}, tombstones=${after.tombstones}`)
text = await bodyText()
pass('clear: button disables when nothing left to clear', await safeEv(`(() => {
  const els = [...document.querySelectorAll('button')]
  const el = els.find((e) => e.textContent.trim().replace(/\\s+/g, ' ').includes('Clear pantry & shopping list'))
  return el ? el.disabled : null
})()`) === true)

// ── Shopping add vs a corrupt (nameless) row — the "can't add items to the
// shopping list" bug. ensureShoppingEntry's dedupe filter used to call
// .toLowerCase() on s.name and throw an unhandled TypeError, so every add
// failed silently (no row, no toast); the suggested-chips render path had the
// same landmine. Uses raw IndexedDB (like scripts/repro-shopping2.mjs) so it
// works against both dev and preview servers.
await send('Page.navigate', { url: `${BASE}/#/shopping` })
await sleep(2500)
const seedCorrupt = await ev(`(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('PantryDB')
    r.onsuccess = () => res(r.result)
r.onerror = () => rej(r.error)
  })
  const put = (store, row) => new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite')
    tx.objectStore(store).put(row)
    tx.oncomplete = res
    tx.onerror = () => rej(tx.error)
  })
  // nameless shopping row, exactly like a bad gist/backup import would plant
  await put('shopping', { id: 'corrupt-1', catalogId: null, qty: 1, unit: 'pcs', checked: false, auto: false, createdAt: Date.now() - 5000 })
  // out-of-stock item so the suggested-chips filter actually scans the corrupt row
  await put('items', { id: 'lowitem-1', name: 'Low Test Item', qty: 0, lowStock: 1, unit: 'pcs', zoneId: 'pantry', catalogId: null, iconId: 'box', tint: '', opened: false, expiryDate: '', purchaseDate: '', notes: '', createdAt: Date.now(), updatedAt: Date.now() })
  db.close()
  return true
})()`)
await sleep(800) // let the live queries re-render
text = await bodyText()
pass('shopping: page renders with corrupt nameless row present', seedCorrupt === true && text.includes('Shopping list'))
const excBeforeCorrupt = exceptions.length
await setInput('input[placeholder^="Add to list"]', 'Ghost Proof Milk')
await sleep(150)
await safeEv(`(() => { const b = document.querySelector('button[aria-label="Add"]'); if (b) { b.click(); return true } return false })()`)
await sleep(800)
const corruptAdd = await ev(`(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('PantryDB')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  const rows = await new Promise((res, rej) => {
    const rq = db.transaction('shopping').objectStore('shopping').getAll()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  db.close()
  return { added: rows.some((r) => r.name === 'Ghost Proof Milk'), total: rows.length }
})()`)
pass('shopping: add succeeds despite corrupt nameless row', corruptAdd.added === true && corruptAdd.total >= 2, JSON.stringify(corruptAdd))
text = await bodyText()
pass('shopping: added item visible + success toast', text.includes('Ghost Proof Milk') && text.includes('added to list'))
pass('shopping: no exceptions during corrupt-row add', exceptions.length === excBeforeCorrupt, exceptions.slice(excBeforeCorrupt).join(' | ').slice(0, 200))

// ═══ TEST 9: shopping add-input quick-pick predicts + links catalog products ═══
// Mirrors the pantry add form: typing ranks the catalog via rankCatalog, Enter
// picks the highlighted match into the row (carrying unit/icon/zone + a
// catalogId link), Enter again adds it. Typo "milnk" must surface the Milk
// product; Escape dismisses the panel; typing re-opens it. Each setInput uses a
// different value on purpose — React's input-value tracker suppresses onChange
// when the value is set to what it already is.
const excBeforeShopPick = exceptions.length
await nav('/shopping')
const typeShopName = (v) => setInput('input[placeholder^="Add to list"]', v)
const shopKey = (key) => safeEv(`(() => {
  const el = document.querySelector('input[placeholder^="Add to list"]')
  if (!el) return false
  el.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true }))
  return true
})()`)
await typeShopName('milnk')
await sleep(600)
text = await bodyText()
pass('shop-pick: close spelling "milnk" predicts Full Cream Milk', text.includes('Full Cream Milk'),
  text.includes('Full Cream Milk') ? 'typo tolerated' : 'no Milk row')
await shopKey('Escape')
await sleep(400)
text = await bodyText()
pass('shop-pick: Escape dismisses the suggestion panel', !text.includes('Full Cream Milk'), 'panel closed')
await typeShopName('milk')
await sleep(600)
text = await bodyText()
pass('shop-pick: typing re-opens the dismissed panel', text.includes('Full Cream Milk'))
const shopPickEnter = await shopKey('Enter')
await sleep(500)
const shopPickedName = await safeEv(`(() => {
  const el = document.querySelector('input[placeholder^="Add to list"]')
  return el ? el.value : null
})()`)
pass('shop-pick: Enter picks the highlighted match into the field', shopPickEnter && /Milk/i.test(shopPickedName || ''), `name="${shopPickedName}"`)
const shopSelVal = await safeEv(`(() => {
  const sel = document.querySelector('select')
  return sel ? sel.value : null
})()`)
text = await bodyText()
pass('shop-pick: linked-to-catalog hint shown', text.includes('Linked to catalog'))
await shopKey('Enter') // adds the picked product, linked to its catalog row
await sleep(800)
const shopRows = await idb('shopping')
const shopRow = shopRows.find((r) => r.name === shopPickedName)
const shopCat = (await idb('catalog')).find((c) => c.name === shopPickedName)
pass('shop-pick: row linked to catalog with product unit + icon',
  Boolean(shopRow && shopCat && shopRow.catalogId === shopCat.id && shopRow.unit === shopCat.unit && shopRow.iconId),
  shopRow ? `catalogId=${shopRow.catalogId} unit=${shopRow.unit}` : 'row not found')
pass('shop-pick: unit select carried the product unit', Boolean(shopCat) && shopSelVal === shopCat.unit, `select="${shopSelVal}" vs catalog="${shopCat?.unit}"`)
pass('shop-pick: no JS exceptions during the flow', exceptions.length === excBeforeShopPick, `${exceptions.length - excBeforeShopPick} new`)

console.log('\n===== EXCEPTIONS =====')
console.log(exceptions.slice(0, 10).join('\n') || '(none)')

ws.close()
chrome.kill()
process.exit(results.every((r) => r.ok) && exceptions.length === 0 ? 0 : 1)
