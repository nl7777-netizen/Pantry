import { ICONS, iconById } from './icons.jsx'

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Build a keyword → icon index once. Keywords must match as WHOLE words
// (with an optional s/es plural), never as substrings inside longer words:
// a raw `includes` let "kale" match the keyword "ale" (beer icon) and
// "hamburger buns" match "ham".
const kwIndex = []
for (const ic of ICONS) {
  for (const k of ic.kw) {
    const n = norm(k)
    // Plural handling: consonant+y keywords ("berry") also match their -ies
    // form ("berries"); everything else takes an optional s/es suffix.
    const endsConstY = n.length > 1 && /[^aeiou]y$/.test(n)
    const literal = endsConstY ? n.slice(0, -1) : n
    const suffix = endsConstY ? '(?:y|ies)' : '(?:es|s)?'
    kwIndex.push([new RegExp(`\\b${esc(literal)}${suffix}\\b`), n.length, ic.id])
  }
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
  for (const [re, kwLen, id] of kwIndex) {
    if (!re.test(text)) continue
    const ic = iconById[id]
    if (!ic) continue // defensive: keyword index and icon table must stay in sync
    // Matches are always whole words now, so specificity is keyword length.
    let score = kwLen
    // category alignment bonus
    if (category && ic.cat === category) score += 6
    if (score > bestScore) {
      bestScore = score
      best = id
    }
  }
  return best
}
