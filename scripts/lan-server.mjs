#!/usr/bin/env node
// Pantry LAN server — zero-dependency static server + OpenAI-compatible proxy.
//
// Why: the Brilliance/Radiance LLM server listens on 127.0.0.1:8000 only, and
// the live app on GitHub Pages (HTTPS) can't call plain-http local addresses
// (mixed content). This server solves both at once for devices on the same
// Wi-Fi:
//
//   • serves the built app (dist/) on 0.0.0.0:PORT → http://<pc-lan-ip>:8080
//   • reverse-proxies /v1/* to the local LLM on the SAME origin — no CORS
//     setup, no mixed content, no firewall changes on the LLM port
//
// Usage:  npm run build && npm run lan
// Env:    PORT (default 8080), HOST (default 0.0.0.0),
//         LLM_URL (default http://127.0.0.1:8000)

import { createServer, request as upstreamRequest } from 'node:http'
import { readFile, stat, appendFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces, tmpdir } from 'node:os'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)), 'dist')
const HOST = process.env.HOST || '0.0.0.0'
const PORT = Number(process.env.PORT || 8080)
const UPSTREAM = (process.env.LLM_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
const LOG_FILE = join(tmpdir(), 'pantry-lan-server.log')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization',
  'access-control-max-age': '86400',
}

function log(line) {
  const entry = `[${new Date().toISOString()}] ${line}\n`
  console.log(entry.trimEnd())
  appendFile(LOG_FILE, entry).catch(() => {})
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    ...CORS_HEADERS,
  })
  res.end(body)
}

// ── /v1/* → Brilliance/Radiance reverse proxy ──────────────────────────────
function proxyLlm(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS)
    return res.end()
  }
  const headers = { ...req.headers, host: new URL(UPSTREAM).host }
  for (const h of ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-connection']) {
    delete headers[h]
  }

  const up = upstreamRequest(`${UPSTREAM}${req.url}`, { method: req.method, headers }, (upRes) => {
    const out = { ...upRes.headers }
    delete out.connection
    delete out['keep-alive']
    Object.assign(out, CORS_HEADERS)
    res.writeHead(upRes.statusCode, out)
    upRes.pipe(res)
  })
  up.on('error', (err) => {
    log(`proxy error: ${err.code || err.message}`)
    if (!res.headersSent) {
      sendJson(res, 502, {
        error: {
          message: `LAN proxy cannot reach the local LLM server at ${UPSTREAM} (${err.code || err.message}). Is Brilliance/Radiance running?`,
          type: 'lan_proxy_upstream_error',
        },
      })
    } else {
      res.end()
    }
  })
  req.pipe(up)
}

// ── static files from dist/ (SPA fallback to index.html) ───────────────────
async function serveStatic(req, res) {
  let rel
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://lan.local').pathname)
  } catch {
    return sendJson(res, 400, { error: { message: 'Bad request path' } })
  }
  if (rel === '/') rel = '/index.html'
  const filePath = normalize(join(ROOT, rel))
  const rootWithSep = ROOT.endsWith(sep) ? ROOT : ROOT + sep
  if (filePath !== ROOT && !filePath.startsWith(rootWithSep)) {
    return sendJson(res, 403, { error: { message: 'Forbidden' } })
  }

  let target = filePath
  try {
    const st = await stat(target)
    if (st.isDirectory()) target = join(target, 'index.html')
  } catch {
    // SPA fallback: unknown paths without a file extension serve the app shell
    if (extname(rel)) return sendJson(res, 404, { error: { message: 'Not found' } })
    target = join(ROOT, 'index.html')
  }

  let data
  try {
    data = await readFile(target)
  } catch {
    return sendJson(res, 500, { error: { message: `Cannot read ${target} — run "npm run build" first?` } })
  }

  const ext = extname(target).toLowerCase()
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': data.length,
    'cache-control':
      ext === '.html'
        ? 'no-cache'
        : target.includes(`${sep}assets${sep}`)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  res.end(data)
}

const server = createServer((req, res) => {
  const url = req.url || '/'
  if (url === '/healthz') {
    return sendJson(res, 200, { ok: true, app: 'pantry-lan-server', upstream: UPSTREAM })
  }
  if (url === '/v1' || url.startsWith('/v1/')) return proxyLlm(req, res)
  return serveStatic(req, res).catch((err) => {
    log(`static error: ${err.message}`)
    if (!res.headersSent) sendJson(res, 500, { error: { message: 'Internal LAN server error' } })
  })
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${PORT} is already in use. Stop the other process, or pick another port: ` +
        `PowerShell → $env:PORT=8090; npm run lan`
    )
    process.exit(1)
  }
  throw err
})

server.listen(PORT, HOST, () => {
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address)
  log(`Pantry LAN server listening on ${HOST}:${PORT} — serving ${ROOT}`)
  log(`LLM proxy: ${UPSTREAM}/v1/* on the same origin`)
  for (const ip of ips.length ? ips : ['localhost']) {
    log(`Open on your phone (same Wi-Fi): http://${ip}:${PORT}`)
  }
  log(`Health: http://localhost:${PORT}/healthz · Log: ${LOG_FILE}`)
})