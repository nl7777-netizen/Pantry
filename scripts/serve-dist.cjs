// Tiny static file server for the built app (smoke tests / local preview).
const http = require('http')
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..', 'dist')
const port = process.env.PORT || 4173

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
}

http
  .createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0])
    if (urlPath === '/') urlPath = '/index.html'
    const file = path.join(root, path.normalize(urlPath).replace(/^([.][.][/\\])+/, ''))
    if (!file.startsWith(root)) {
      res.writeHead(403)
      return res.end('forbidden')
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        // SPA fallback: unknown non-asset path → index.html
        fs.readFile(path.join(root, 'index.html'), (e2, html) => {
          if (e2) {
            res.writeHead(404)
            return res.end('not found')
          }
          res.writeHead(200, { 'Content-Type': 'text/html' })
          res.end(html)
        })
        return
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
      res.end(data)
    })
  })
  .listen(port, '127.0.0.1', () => console.log(`serving ${root} at http://127.0.0.1:${port}`))
