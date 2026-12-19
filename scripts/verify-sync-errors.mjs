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
  return { send, evalJs, close: () => ws.close() }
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
  window.__mock = { mode: 'ok', log: [] }
  const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } })
  window.fetch = async (url, opts) => {
    const u = String(url)
    if (!u.includes('api.github.com')) return realFetch(url, opts)
    const m = window.__mock
    const method = ((opts && opts.method) || 'GET').toUpperCase()
    m.log.push(method + ' ' + u)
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
  await client.evalJs(`window.__mock.mode = ${JSON.stringify(mode)}; window.__mock.log = []; 'ok'`)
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