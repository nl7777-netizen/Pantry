// Shopping rows must always carry a non-empty string `name`. The dedupe
// filter in ensureShoppingEntry() and the suggested-chips computation call
// .toLowerCase() on it, and restockPurchased() copies it into new items rows —
// so a single nameless row (planted by an old bundle, a hand-edited gist, or a
// malformed backup import) made every add fail silently and could crash pages.
// These pure helpers heal such rows in place. They never delete: a device
// holding the intact original of the same row must not lose data through a
// repair that propagates via sync.

const catName = (c) => (c && typeof c.name === 'string' ? c.name.trim() : '')

/**
 * Ensure a shopping row `s` has a usable non-empty string name, in place.
 * `catalog` is a list of catalog rows used to recover the real product name
 * via s.catalogId. Returns true if the row was changed.
 */
export function repairShoppingName(s, catalog = []) {
  if (!s || typeof s !== 'object') return false
  if (typeof s.name === 'string') {
    const t = s.name.trim()
    if (t) {
      if (t !== s.name) {
        s.name = t
        return true
      }
      return false
    }
  } else if (typeof s.name === 'number' && Number.isFinite(s.name)) {
    // A hand-edited gist could carry e.g. 5 — keep the information.
    s.name = String(s.name)
    return true
  }
  const cat = s.catalogId ? catalog.find((c) => c && c.id === s.catalogId) : null
  s.name = catName(cat) || 'Item'
  return true
}

/** Repair a whole shopping payload in place; returns the number of rows changed. */
export function repairShoppingNames(rows, catalog = []) {
  if (!Array.isArray(rows)) return 0
  let n = 0
  for (const s of rows) if (repairShoppingName(s, catalog)) n++
  return n
}
