const fs = require('fs')
const path = require('path')
const lucide = require('lucide-react')

const srcDir = path.join(__dirname, '..', 'src')
let missing = 0

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(jsx?|js)$/.test(e.name)) check(p)
  }
}

function check(file) {
  const content = fs.readFileSync(file, 'utf8')
  const re = /import\s*\{([\s\S]*?)\}\s*from\s*['"]lucide-react['"]/g
  let m
  while ((m = re.exec(content))) {
    const names = m[1].split(',').map((s) => s.trim()).filter(Boolean)
    for (const n of names) {
      if (!lucide[n]) {
        console.log(`MISSING: ${n}  (in ${path.relative(srcDir, file)})`)
        missing++
      }
    }
  }
}

walk(srcDir)
console.log(missing ? `${missing} missing icon(s)` : 'all lucide icons OK')
process.exit(missing ? 1 : 0)
