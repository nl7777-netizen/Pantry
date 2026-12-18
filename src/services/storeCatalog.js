// storeCatalog.js — search & import the bundled supermarket product catalog.
//
// The catalog itself (src/data/storeCatalog.json) is generated at build time by
// scripts/build-store-catalog.mjs: a curated core of real AU products across
// Woolworths / Coles / Aldi / Tong Li, plus best-effort live Aldi & Coles
// enrichment. It ships inside the app as a lazily-loaded chunk, so searching
// works offline with zero network calls.
//
// "Import" upserts a product into the Dexie `catalog` table. Once there it is
// instantly available to the quick-pick in ItemForm, SnapFlow recognition,
// restock and the shopping list — which is exactly the "better product
// identification" payoff.

import { db, uid } from '../db/db.js'
import { matchIcon, suggestCategory } from '../data/iconMatcher.js'

const norm = (s) => String(s || '').toLowerCase().trim()

let _catalogPromise = null
/** Lazy-load the bundled catalog JSON once; reused by every search. */
export function loadStoreCatalog() {
  if (!_catalogPromise) {
    _catalogPromise = import('../data/storeCatalog.json').then((m) => m.default || m)
  }
  return _catalogPromise
}

/** Catalog metadata (generated-at, per-source status, store counts) for the UI. */
export async function getStoreCatalogMeta() {
  const data = await loadStoreCatalog()
  return {
    generatedAt: data.generatedAt,
    total: data.total,
    storeCounts: data.storeCounts || {},
    sources: data.sources || {},
    note: data.note || '',
  }
}

// ── Search ────────────────────────────────────────────────────────────────
function scoreProduct(p, t) {
  const name = norm(p.name)
  const brand = norm(p.brand)
  const size = norm(p.packSize)
  if (name === t) return 100
  if (name.startsWith(t)) return 80
  if (name.includes(t)) return 60
  const words = t.split(/\s+/).filter(Boolean)
  if (words.length > 1 && words.every((w) => name.includes(w))) return 50
  if (brand && brand.includes(t)) return 40
  if (size.includes(t)) return 20
  return 0
}

/**
 * Search the bundled catalog.
 * @param {string} query  free-text term (name / brand / pack size)
 * @param {object} opts   { store, category, limit }
 */
export async function searchStoreProducts(query, { store = '', category = '', limit = 60 } = {}) {
  const data = await loadStoreCatalog()
  let items = data.products || []
  if (store) items = items.filter((p) => p.store === store)
  if (category) items = items.filter((p) => p.category === category)
  const t = norm(query)
  if (t) {
    items = items
      .map((p) => ({ p, score: scoreProduct(p, t) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
      .slice(0, limit)
      .map((x) => x.p)
  } else {
    items = items.slice(0, limit)
  }
  return items
}

/** Distinct store names present in the bundle, in a stable order. */
export async function getStoreNames() {
  const data = await loadStoreCatalog()
  const order = ['Woolworths', 'Coles', 'Aldi', 'Tong Li']
  const seen = new Set((data.products || []).map((p) => p.store))
  return order.filter((s) => seen.has(s))
}

// ── Import into the local catalog ─────────────────────────────────────────
const SHELF_LIFE = {
  dairy: [10, 5],
  eggs: [21, 10],
  meat: [3, 1],
  seafood: [2, 1],
  produce: [7, 3],
  frozen: [90, 30],
  household: [730, 365],
  default: [365, 90],
}
function defaultZone(category) {
  if (category === 'dairy' || category === 'eggs' || category === 'meat' || category === 'seafood' || category === 'produce') return 'fridge'
  if (category === 'frozen') return 'freezer'
  return 'pantry'
}

function toCatalogRow(p) {
  const category = p.category || suggestCategory(p.name) || 'staples'
  const [unopened, opened] = SHELF_LIFE[category] || SHELF_LIFE.default
  return {
    id: uid(),
    barcode: p.barcode || '',
    brand: p.brand || '',
    name: p.name,
    store: p.store || '',
    unit: p.unit || 'pcs',
    packSize: p.packSize || '',
    category,
    iconId: matchIcon(p.name, category) || 'box',
    tint: '',
    thumb: null,
    zone: p.zone || defaultZone(category),
    shelfLifeUnopenedDays: unopened,
    shelfLifeOpenedDays: opened,
    url: p.url || '',
    source: p.live ? `${p.store} · live` : `${p.store} · bundled`,
    // Non-indexed extras that ride along (used by the store UI / future views):
    imageUrl: p.image || '',
    price: p.price ?? null,
    priceDisplay: p.priceDisplay || '',
    sourceId: p.sourceId || '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastUsed: Date.now(),
  }
}

const rowKey = (c) => `${norm(c.name)}|${norm(c.store)}`

/**
 * Import one bundled product into db.catalog. Upserts on name+store so repeat
 * imports never create duplicates. Returns the existing or newly created row.
 */
export async function importStoreProduct(p) {
  if (!p || !p.name) return null
  const existing = await db.catalog
    .filter((c) => norm(c.name) === norm(p.name) && norm(c.store) === norm(p.store))
    .first()
  if (existing) {
    // Refresh metadata but keep the user's icon / photo / shelf-life edits.
    await db.catalog.update(existing.id, {
      brand: p.brand || existing.brand,
      packSize: p.packSize || existing.packSize,
      url: p.url || existing.url,
      imageUrl: p.image || existing.imageUrl,
      price: p.price ?? existing.price,
      priceDisplay: p.priceDisplay || existing.priceDisplay,
      updatedAt: Date.now(),
    })
    return { ...existing, refreshed: true }
  }
  const row = toCatalogRow(p)
  await db.catalog.put(row)
  return { ...row, created: true }
}

/**
 * Import many products (e.g. a whole store or a starter pack). Loads the
 * catalog once, then upserts each. Returns { created, refreshed, skipped }.
 */
export async function importStoreProducts(products) {
  const existing = await db.catalog.toArray()
  const keys = new Set(existing.map(rowKey))
  let created = 0
  let refreshed = 0
  let skipped = 0
  const now = Date.now()
  await db.transaction('rw', db.catalog, async () => {
    for (const p of products || []) {
      if (!p || !p.name) { skipped++; continue }
      const k = `${norm(p.name)}|${norm(p.store)}`
      if (keys.has(k)) { refreshed++; continue }
      keys.add(k)
      await db.catalog.put(toCatalogRow(p))
      created++
    }
  })
  return { created, refreshed, skipped, now }
}

/**
 * Convenience: import every bundled product for a given store (or all stores).
 */
export async function importStore(store) {
  const data = await loadStoreCatalog()
  const items = store ? (data.products || []).filter((p) => p.store === store) : data.products || []
  return importStoreProducts(items)
}