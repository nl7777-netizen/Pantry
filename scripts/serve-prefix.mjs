// Serves ./dist under a URL prefix (simulates https://user.github.io/<repo>/).
// Usage: node scripts/serve-prefix.mjs <prefix> [port]   e.g. /my-pantry 4174
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const [, , prefix = '/', portArg = '4174'] = process.argv
const port = Number(portArg)
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  let p = decodeURIComponent(url.pathname)
  if (!p.startsWith(prefix)) { res.writeHead(404); return res.end('not found') }
  p = p.slice(prefix.length) || '/'
  if (p === '/') p = '/index.html'
  const file = normalize(join(dist, p))
  if (!file.startsWith(dist)) { res.writeHead(403); return res.end('forbidden') }
  try {
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('not found: ' + p)
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`serving dist under ${prefix} at http://localhost:${port}${prefix}`)
})
