// Catalog quick-pick matching for the add-item form.
//
// rankCatalog(all, query, limit) scores every catalog product against a
// normalized query and returns the best matches, ordered by match quality:
//
//   tier 0  name is an exact match
//   tier 1  name starts with the query (prefix)
//   tier 2  name contains the query
//   tier 3  brand or barcode contains the query
//   tier 4  close spelling — the query is within edit distance ≤ threshold
//           of the full name or of one of its words, or (for multi-word
//           queries) every query word matches a name word (typo tolerance:
//           "milnk" still finds "Full Cream Milk 2L")
//
// Ties break alphabetically; the result is capped at `limit` rows.

const norm = (s) => String(s || '').toLowerCase().trim()

// Plain Levenshtein distance, two rolling rows. Product names and queries
// are short, so the O(m·n) table is cheap enough for the whole catalog.
export function editDistance(a, b) {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  let curr = new Array(n + 1)
  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    const swap = prev
    prev = curr
    curr = swap
  }
  return prev[n]
}

// Longer queries tolerate one more edit ("milnk"→"milk" is distance 1, but a
// 2–4 char query like "pan" must not reach "pasta" at distance 2).
const fuzzyMax = (t) => (t.length >= 5 ? 2 : 1)

function fuzzyClose(candidate, query, max) {
  return (
    candidate.length >= 3 &&
    Math.abs(candidate.length - query.length) <= max &&
    editDistance(candidate, query) <= max
  )
}

function tierFor(c, t) {
  const name = norm(c.name)
  if (name === t) return 0
  if (name.startsWith(t)) return 1
  if (name.includes(t)) return 2
  const brand = norm(c.brand)
  if (brand.includes(t) || (c.barcode && String(c.barcode).includes(t))) return 3
  const max = fuzzyMax(t)
  if (fuzzyClose(name, t, max)) return 4
  const nameWords = name.split(/[^a-z0-9]+/).filter(Boolean)
  if (nameWords.some((w) => fuzzyClose(w, t, max))) return 4
  // Multi-word typo tolerance: every query word (≥3 chars) must match some
  // name word exactly, by prefix, or within its own fuzzy distance — so
  // "chiken breast" still finds "Chicken Breast Fillets 500g".
  const qWords = t.split(/[^a-z0-9]+/).filter((w) => w.length >= 3)
  if (
    qWords.length >= 2 &&
    qWords.every((w) =>
      nameWords.some((nw) => nw === w || nw.startsWith(w) || fuzzyClose(nw, w, fuzzyMax(w))),
    )
  )
    return 4
  return null
}

export function rankCatalog(all, query, limit = 6) {
  const t = norm(query)
  if (t.length < 2) return []
  return all
    .map((c) => ({ c, tier: tierFor(c, t) }))
    .filter((x) => x.tier !== null)
    .sort((a, b) => a.tier - b.tier || norm(a.c.name).localeCompare(norm(b.c.name)))
    .slice(0, limit)
    .map((x) => x.c)
}