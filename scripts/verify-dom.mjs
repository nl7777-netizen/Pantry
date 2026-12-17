// Headless Chrome DOM verification via CDP (real-time waits, console capture).
// Usage: node scripts/verify-dom.mjs <url> [url2 ...]
const [,, ...urls] = process.argv
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PORT = process.env.CDP_PORT || '9222'
const { spawn } = await import('node:child_process')
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = mkdtempSync(join(tmpdir(), 'pantry-cdp-'))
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
const consoleMsgs = []
const exceptions = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) }
  if (m.method === 'Runtime.consoleAPICalled') {
    consoleMsgs.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
  }
  if (m.method === 'Runtime.exceptionThrown') {
    exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'unknown')
  }
}
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id
  pending.set(mid, res)
  ws.send(JSON.stringify({ id: mid, method, params }))
})

await send('Runtime.enable')
await send('Page.enable')

const results = []
for (const url of urls) {
  await send('Page.navigate', { url })
  await sleep(3500) // real-time: let React mount + Dexie seed/queries resolve
  const r = await send('Runtime.evaluate', {
    expression: 'document.body.innerText',
    returnByValue: true,
  })
  const text = r?.result?.value || ''
  results.push({ url, text })
}

console.log('===== RESULTS =====')
for (const { url, text } of results) {
  console.log(`\n########## ${url}  (body text ${text.length} chars) ##########`)
  console.log(text.slice(0, 3500))
}
console.log('\n===== CONSOLE =====')
console.log(consoleMsgs.filter((m) => m).slice(0, 20).join('\n') || '(no console messages)')
console.log('\n===== EXCEPTIONS =====')
console.log(exceptions.slice(0, 10).join('\n') || '(none)')

ws.close()
chrome.kill()
process.exit(0)
