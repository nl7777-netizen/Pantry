import { ICONS, iconById } from './icons.jsx'

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

// Build a keyword → icon index once.
const kwIndex = []
for (const ic of ICONS) {
  for (const k of ic.kw) kwIndex.push([norm(k), ic.id])
}

/**
 * Auto-icon matcher: picks the most specific icon for a product name.
 * Longer keyword matches win (so "chili flakes" beats "chili" for spices, etc.).
 * `category` is an optional legacy hint carried by old catalog rows — the
 * food-type taxonomy is gone; storage zones are the only categories now.
 */
export function matchIcon(name, category) {
  const text = norm(name)
  if (!text) return null
  let best = null
  let bestScore = 0
  for (const [kw, id] of kwIndex) {
    if (!text.includes(kw)) continue
    const ic = iconById[id]
    let score = kw.length
    // word-boundary-ish bonus: whole keyword as a word
    if (new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) score += 4
    // category alignment bonus
    if (category && ic.cat === category) score += 6
    if (score > bestScore) {
      bestScore = score
      best = id
    }
  }
  return best
}
