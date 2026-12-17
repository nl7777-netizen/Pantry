// Generates the PWA PNG icons from a single SVG logo using sharp.
// Run with: npm run icons   (writes into public/icons/)
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

const jar = `
  <rect x="18" y="12" width="28" height="10" rx="4" fill="#4c8a33"/>
  <path d="M20 22h24a4 4 0 0 1 4 4v18a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8V26a4 4 0 0 1 4-4z" fill="#fff6ea"/>
  <rect x="22" y="33" width="20" height="10" rx="3" fill="#f4c542"/>
`

const logo = (bg, inset) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${inset ? 0 : 14}" fill="${bg}"/>
  ${inset ? `<g transform="translate(8 8) scale(0.75)">${jar}</g>` : jar}
</svg>`

const jobs = [
  ['icon-192.png', logo('#e07a3f', false), 192],
  ['icon-512.png', logo('#e07a3f', false), 512],
  // maskable: full-bleed background, artwork pulled into the safe zone
  ['maskable-512.png', logo('#e07a3f', true), 512],
  ['apple-touch-icon.png', logo('#e07a3f', false), 180],
]

for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg), { density: 300 })
    .resize(size, size)
    .png()
    .toFile(join(outDir, name))
  console.log('wrote', name, `(${size}x${size})`)
}
console.log('done')
