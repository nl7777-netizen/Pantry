import { ICONS, iconById, categoryById } from './icons.jsx'

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

// Build a keyword → icon index once.
const kwIndex = []
for (const ic of ICONS) {
  for (const k of ic.kw) kwIndex.push([norm(k), ic.id])
}

/**
 * Auto-icon matcher: picks the most specific icon for a product name + category.
 * Longer keyword matches win (so "chili flakes" beats "chili" for spices, etc.).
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

/** Suggest a category from a name, given no category is known. */
export function suggestCategory(name) {
  const id = matchIcon(name, null)
  if (!id) return null
  return iconById[id].cat
}

/** Category label/color for badge display. */
export function categoryBadge(category) {
  return categoryById[category] || null
}
