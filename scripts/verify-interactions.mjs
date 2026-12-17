// CDP interaction test: opened-toggle use-by adjustment, photo/icon view toggle, SW registration.
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const { spawn } = await import('node:child_process')
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = 'http://localhost:4173'
const profile = mkdtempSync(join(tmpdir(), 'pantry-int-'))
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, '--remote-debugging-port=9223', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pass = 0, fail = 0
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  [${extra}]` : ''}`)
  ok ? pass++ : fail++
}

async function getTarget() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9223/json/list')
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
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r?.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)))
  return r?.result?.value
}

await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: `${BASE}/#/inventory` })
await sleep(4000) // fresh profile → seed + queries

// ── Test 1: SW registration (prod build) ──
const swReg = await evalJs(`(async () => {
  if (!('serviceWorker' in navigator)) return 'no-sw-support'
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.scope : 'none'
})()`)
check('service worker registered', Boolean(swReg) && swReg !== 'none' && /localhost/.test(String(swReg)), String(swReg))

// ── Test 2: opened toggle adjusts use-by ──
// Whole Milk: seeded expiry = today+5, catalog opened shelf life = 3 days.
const before = await evalJs(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Edit Whole Milk')
  if (!btn) return 'no-button'
  btn.click()
  return 'clicked'
})()`)
check('opened item edit sheet', before === 'clicked', String(before))
await sleep(500)

const expiryBefore = await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  const inputs = [...modal.querySelectorAll('input[type=date]')]
  return inputs.map(i => i.value).join(',')
})()`)
check('edit sheet shows purchase+expiry dates', expiryBefore.split(',').length === 2, expiryBefore)

await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  const cb = [...modal.querySelectorAll('input[type=checkbox]')].find(c => c.closest('label')?.textContent?.includes('Opened'))
  cb.click()
  return 'toggled'
})()`)
await sleep(600) // async catalog lookup

const expiryAfter = await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  return [...modal.querySelectorAll('input[type=date]')][1].value
})()`)
const [origExp] = expiryBefore.split(',')
const tomorrowPlus3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
check('opened toggle shortened use-by to today+3', expiryAfter === tomorrowPlus3 && expiryAfter !== origExp, `${origExp} → ${expiryAfter} (expected ${tomorrowPlus3})`)

// un-open → back to unopened shelf life from purchase date (today-3 + 10 = today+7)
await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  const cb = [...modal.querySelectorAll('input[type=checkbox]')].find(c => c.closest('label')?.textContent?.includes('Opened'))
  cb.click()
  return 'untoggled'
})()`)
await sleep(600)
const expiryRestored = await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  return [...modal.querySelectorAll('input[type=date]')][1].value
})()`)
const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
check('un-open restores use-by (purchase+10d)', expiryRestored === plus7, `${expiryRestored} (expected ${plus7})`)

// save
await evalJs(`(() => {
  const modal = document.querySelector('.fixed.inset-0')
  const b = [...modal.querySelectorAll('button')].find(x => x.textContent.includes('Save changes'))
  b.click()
  return 'saved'
})()`)
await sleep(500)

// ── Test 3: photo thumbnail vs clean icon toggle ──
// Inject a tiny JPEG blob thumbnail into Whole Milk's item record.
const thumbInjected = await evalJs(`(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('PantryDB')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  const item = await new Promise((res, rej) => {
    const t = db.transaction('items', 'readwrite')
    const rq = t.objectStore('items').getAll()
    rq.onsuccess = () => res(rq.result)
    rq.onerror = () => rej(rq.error)
  })
  const milk = item.find(i => i.name === 'Whole Milk')
  const c = document.createElement('canvas'); c.width = 64; c.height = 64
  const x = c.getContext('2d'); x.fillStyle = '#4c8a33'; x.fillRect(0, 0, 64, 64)
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg'))
  await new Promise((res, rej) => {
    const t = db.transaction('items', 'readwrite')
    const st = t.objectStore('items')
    st.put({ ...milk, thumb: blob, useThumb: true })
    t.oncomplete = res; t.onerror = () => rej(t.error)
  })
  db.close()
  return milk.id
})()`)
check('injected photo thumbnail into item', typeof thumbInjected === 'string', String(thumbInjected).slice(0, 24))
await send('Page.reload')
await sleep(3000)

const cardImg = await evalJs(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Edit Whole Milk')
  const card = btn.closest('.card')
  return card.querySelector('img') ? 'img' : (card.querySelector('svg') ? 'svg' : 'none')
})()`)
check('item card shows photo thumbnail', cardImg === 'img', cardImg)

// open edit → icon picker
await evalJs(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Edit Whole Milk')
  btn.click()
  return 'ok'
})()`)
await sleep(400)
await evalJs(`(() => {
  const modals = document.querySelectorAll('.fixed.inset-0')
  const form = modals[modals.length - 1]
  const iconBtn = form.querySelector('button[title="Change icon"]')
  iconBtn.click()
  return 'ok'
})()`)
await sleep(400)
const pickerState = await evalJs(`(() => {
  const modals = document.querySelectorAll('.fixed.inset-0')
  const picker = modals[modals.length - 1]
  const txt = picker.innerText
  return {
    photo: txt.includes('Photo thumbnail'),
    icon: txt.includes('Clean icon'),
  }
})()`)
check('icon picker offers Photo/Clean-icon toggle', pickerState.photo && pickerState.icon, JSON.stringify(pickerState))

// switch to Clean icon + apply + save
await evalJs(`(() => {
  const modals = document.querySelectorAll('.fixed.inset-0')
  const picker = modals[modals.length - 1]
  const b = [...picker.querySelectorAll('button')].find(x => x.textContent.includes('Clean icon'))
  b.click()
  return 'ok'
})()`)
await sleep(200)
await evalJs(`(() => {
  const modals = document.querySelectorAll('.fixed.inset-0')
  const picker = modals[modals.length - 1]
  const b = [...picker.querySelectorAll('button')].find(x => x.textContent.trim() === 'Use icon')
  b.click()
  return 'ok'
})()`)
await sleep(300)
await evalJs(`(() => {
  const modals = document.querySelectorAll('.fixed.inset-0')
  const form = modals[modals.length - 1]
  const b = [...form.querySelectorAll('button')].find(x => x.textContent.includes('Save changes'))
  b.click()
  return 'ok'
})()`)
await sleep(500)
const cardAfterToggle = await evalJs(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Edit Whole Milk')
  const card = btn.closest('.card')
  return card.querySelector('img') ? 'img' : (card.querySelector('svg') ? 'svg' : 'none')
})()`)
check('clean-icon toggle hides photo on card', cardAfterToggle === 'svg', cardAfterToggle)

// ── Test 4: 1-tap minus to 0 → undo toast + auto shopping entry ──
await send('Page.navigate', { url: `${BASE}/#/inventory` })
await sleep(2500)
const consumed = await evalJs(`(() => {
  const card = [...document.querySelectorAll('.card')].find(c => c.textContent.includes('Greek Yogurt'))
  if (!card) return 'no-card'
  const minus = card.querySelector('button[aria-label="Decrease"]')
  minus.click()
  return 'clicked-minus'
})()`)
check('1-tap minus consumed item to 0', consumed === 'clicked-minus')
await sleep(700)
// Two toasts are pushed: "Greek Yogurt → 0 g" (with Undo) then "Added to
// shopping list". Look for the one carrying the Undo action.
const toastVisible = await evalJs(`(() => {
  const all = [...document.querySelectorAll('[class*="bg-ink"][class*="shadow-pop"]')]
  const withUndo = all.find(t => t.innerText.includes('Undo'))
  return withUndo ? withUndo.innerText : (all[all.length - 1] ? all[all.length - 1].innerText : '')
})()`)
check('undo toast shown after qty change', /Undo/.test(toastVisible) && /Greek Yogurt/.test(toastVisible), toastVisible.slice(0, 60).replace(/\n/g, ' | '))
await evalJs(`(() => { location.hash = '#/shopping'; return 'nav' })()`)
await sleep(1500)
const shoppingText = await evalJs(`document.body.innerText`)
check('out-of-stock item auto-added to shopping list', shoppingText.includes('Greek Yogurt'))

console.log(`\n${pass} passed, ${fail} failed`)
if (exceptions.length) {
  console.log('EXCEPTIONS:')
  console.log(exceptions.slice(0, 5).join('\n'))
}
ws.close()
chrome.kill()
process.exit(fail ? 1 : 0)
