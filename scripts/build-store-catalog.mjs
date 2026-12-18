#!/usr/bin/env node
// build-store-catalog.mjs — generate src/data/storeCatalog.json
//
// Builds the bundled supermarket product catalog the app searches offline.
//
//   Foundation : a curated list of real, common AU products across Woolworths,
//                Coles, Aldi and Tong Li (scripts/curated-products.mjs). This
//                always succeeds and works offline.
//   Enrichment : live product data fetched at build time from the Aldi and
//                Coles APIs (Node has no CORS restriction; neither sends CORS
//                headers so this CANNOT run in the browser). Coles sits behind
//                Incapsula bot protection and throttles aggressively, so its
//                fetches are throttled + retried and failures are non-fatal.
//                Woolworths (site down — cyber attack) and Tong Li (no site)
//                have no live source and are represented by the curated base.
//
// Usage:
//   node scripts/build-store-catalog.mjs            # curated + live enrichment
//   node scripts/build-store-catalog.mjs --offline  # curated only (skip live)
//
// The script NEVER fails on a dead/throttled source: it always writes a valid
// catalog from whatever it could gather (at minimum the curated base).

import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CURATED_PRODUCTS } from './curated-products.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(HERE, '../src/data/storeCatalog.json')
const OFFLINE = process.argv.includes('--offline')

// ── Config ────────────────────────────────────────────────────────────────
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const COLES_KEY = 'eae83861d1cd4de6bb9cd8a2cd6f041e' // public web-app key
const COLES_STORE = '7674' // Coles Melbourne (Broadmeadows) 3000
const ALDI_POINT = 'G452' // Aldi service point

const PER_STORE_CAP = 260 // keep the lazy-loaded bundle reasonable
const COLES_MIN_GAP_MS = 3000 // be polite to Incapsula
const ALDI_MIN_GAP_MS = 1200

// Search terms that sweep the common pantry categories.
const SEARCH_TERMS = [
  'milk', 'bread', 'eggs', 'rice', 'pasta', 'flour', 'sugar', 'olive oil',
  'butter', 'cheese', 'yogurt', 'cereal', 'oats', 'coffee', 'tea', 'chicken',
  'beef', 'salmon', 'prawns', 'bacon', 'tuna', 'tomato sauce', 'soy sauce',
  'noodles', 'canned tomatoes', 'baked beans', 'peanut butter', 'honey',
  'jam', 'potato', 'onion', 'carrot', 'spinach', 'apple', 'banana',
  'strawberry', 'ice cream', 'orange juice', 'corn', 'mustard', 'mayonnaise',
]

// ── Small helpers ─────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(...a)

function normalizeName(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// Dedupe key: store + normalised "name brand packsize".
function dedupeKey(p) {
  return `${p.store}|${normalizeName(p.name)}|${normalizeName(p.brand)}|${normalizeName(p.packSize)}`
}

// Derive a stock unit from a pack-size / content-unit string.
function unitFrom(text) {
  const t = String(text || '').toLowerCase()
  if (/\bkg|kilogram/.test(t)) return 'kg'
  if (/\bg\b|\bgm\b|gram/.test(t)) return 'g'
  if (/\bl\b|litre|liter/.test(t)) return 'L'
  if (/\bml\b|milliliter|millilitre/.test(t)) return 'mL'
  if (/pack|pk\b|multipack|variet/.test(t)) return 'pack'
  if (/\bea\b|each|single/.test(t)) return 'pcs'
  if (/doz/.test(t)) return 'dozn'
  return 'pcs'
}

function defaultZone(category) {
  switch (category) {
    case 'dairy': return 'fridge'
    case 'eggs': return 'fridge'
    case 'meat': return 'fridge'
    case 'seafood': return 'fridge'
    case 'frozen': return 'freezer'
    case 'produce': return 'fridge'
    default: return 'pantry'
  }
}

// Keyword → app category. Order matters (specific before generic).
const CATEGORY_RULES = [
  ['eggs', /\begg/],
  ['seafood', /\bfish|salmon|tuna|prawn|shrimp|seafood|shellfish|calamari|barramundi|snapper|anchovy|sardine/],
  ['meat', /chicken|beef|pork|lamb|bacon|ham|steak|mince|butcher|\bmeat\b|sausage|deli|salami/],
  ['dairy', /milk|cheese|yoghurt|yogurt|butter|\bcream\b|dairy|cheddar|mozzarella|feta|halloumi|parmesan|ricotta/],
  ['frozen', /frozen/],
  ['beverages', /juice|\bdrink|beverage|coffee|\btea\b|water|soft drink|soda|sparkling|smoothie|lemonade|cordial/],
  ['noodles', /noodle|pasta|spaghetti|penne|macaroni|ravioli|udon|soba|ramen|linguine|fusilli/],
  ['sauces', /sauce|condiment|\bspread\b|\bjam\b|jelly|honey|\bsoy\b|vinegar|dressing|mustard|ketchup|mayo|salsa|chutney|\bpaste\b|tapenade/],
  ['spices', /spice|seasoning|\bherb|peppercorn|cumin|paprika|turmeric|curry|cinnamon/],
  ['baking', /baking|\bbake\b|cake|\bicing\b|yeast|bicarb|cornflour|desiccated|custard/],
  ['snacks', /snack|\bchip|crisps|chocolate|confection|candy|biscuit|cookie|\bcake\b|cracker|popcorn|\bnuts\b|candy/],
  ['produce', /fruit|\bveg|produce|salad|potato|onion|carrot|tomato|apple|banana|berr|lettuce|broccoli|capsicum|cucumber|mushroom|avocado|lemon|lime|\bgarlic\b|ginger|spring onion|bok choy|corn\b|pumpkin/],
  ['household', /household|clean|detergent|laundry|paper|tissue|plastic|bin bag|\bfoil\b|\bwrap\b|beauty|personal care|shampoo|\bsoap\b|toothpaste/],
  ['staples', /rice|flour|sugar|\bsalt\b|\boil\b|canned|tinned|\bjar\b|cereal|\boat|bread|baked bean|tuna|peanut butter|grain|polenta|semolina/],
]
function mapCategory(hints, name) {
  const text = `${(hints || []).join(' ')} ${name || ''}`.toLowerCase()
  for (const [cat, re] of CATEGORY_RULES) if (re.test(text)) return cat
  return 'staples'
}

// ── Rate-limited fetch with retry + backoff ───────────────────────────────
let lastColes = 0
let lastAldi = 0

async function getJson(url, headers, attempts = 4) {
  let delay = 1000
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
      const ct = res.headers.get('content-type') || ''
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      if (!ct.includes('json')) throw new Error(`non-json (${ct.includes('html') ? 'html/bot-wall' : ct})`)
      return await res.json()
    } catch (e) {
      if (i === attempts - 1) throw e
      await sleep(delay)
      delay *= 2
    }
  }
  throw new Error('unreachable')
}

// ── Aldi ──────────────────────────────────────────────────────────────────
async function aldiSearch(term, limit = 12) {
  const url =
    `https://asl.api.aldi.com.au/commerce/v3/product-search?currency=AUD&serviceType=walk-in` +
    `&q=${encodeURIComponent(term)}&limit=${limit}&offset=0&sort=relevance&servicePoint=${ALDI_POINT}`
  const since = Date.now() - lastAldi
  if (since < ALDI_MIN_GAP_MS) await sleep(ALDI_MIN_GAP_MS - since)
  lastAldi = Date.now()
  const j = await getJson(url, { Accept: 'application/json', 'User-Agent': UA, Referer: 'https://www.aldi.com.au/' })
  return j.data || []
}

function aldiImage(asset, slug) {
  if (!asset?.url) return null
  return asset.url.replace('{width}', '400').replace('{slug}', slug || '')
}

function normalizeAldi(p) {
  if (!p || p.notForSale || p.discontinued) return null
  const categoryHints = (p.categories || []).map((c) => c.name)
  const category = mapCategory(categoryHints, p.name)
  const priceCents = p.price?.amount
  const brand = p.brandName || null
  return {
    store: 'Aldi',
    sourceId: String(p.sku || ''),
    name: String(p.name || '').trim(),
    brand,
    packSize: p.sellingSize || null,
    category,
    price: typeof priceCents === 'number' ? priceCents / 100 : null,
    priceDisplay: p.price?.amountRelevantDisplay || null,
    unitPrice: p.price?.comparisonDisplay || null,
    image: aldiImage((p.assets || []).find((a) => a.assetType === 'FR01') || (p.assets || [])[0], p.urlSlugText),
    url: p.urlSlugText ? `https://www.aldi.com.au/en/shop/product/${p.urlSlugText}/` : null,
    barcode: null,
    unit: unitFrom(p.contentUnit || p.sellingSize),
    zone: defaultZone(category),
    live: true,
  }
}

// ── Coles ─────────────────────────────────────────────────────────────────
async function colesSearch(term, start = 0) {
  const url =
    `https://www.coles.com.au/api/bff/products/search?storeId=${COLES_STORE}&start=${start}` +
    `&searchTerm=${encodeURIComponent(term)}&excludeAds=true&authenticated=false`
  const since = Date.now() - lastColes
  if (since < COLES_MIN_GAP_MS) await sleep(COLES_MIN_GAP_MS - since)
  lastColes = Date.now()
  return getJson(url, {
    Accept: 'application/json',
    'User-Agent': UA,
    'ocp-apim-subscription-key': COLES_KEY,
    'x-api-version': '2',
    'dsch-channel': 'coles.online.1site.desktop',
    Referer: 'https://www.coles.com.au/',
    'Accept-Language': 'en-AU,en;q=0.9',
  })
}

function normalizeColes(p) {
  if (!p) return null
  const heir = p.merchandiseHeir || {}
  const hints = [heir.categoryGroup, heir.category, heir.subCategory, ...(p.onlineHeirs || []).map((h) => h?.category)].filter(Boolean)
  const category = mapCategory(hints, p.name)
  const now = p.pricing?.now
  const brand = p.brand || null
  const imgUri = p.imageUris?.[0]?.uri
  return {
    store: 'Coles',
    sourceId: String(p.id || ''),
    name: String(p.name || '').trim(),
    brand,
    packSize: p.size || null,
    category,
    price: typeof now === 'number' ? now : null,
    priceDisplay: typeof now === 'number' ? `$${now.toFixed(2)}` : null,
    unitPrice: p.pricing?.unit?.price || p.pricing?.comparable || null,
    image: imgUri ? `https://www.coles.com.au${imgUri}` : null,
    url: p.id ? `https://www.coles.com.au/product-${p.id}` : null,
    barcode: null,
    unit: unitFrom(p.size),
    zone: defaultZone(category),
    live: true,
  }
}

// ── Validate an image URL pattern once (so we don't ship a wall of broken <img>) ──
async function imageWorks(url, referer) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: referer }, signal: AbortSignal.timeout(12000) })
    const ct = res.headers.get('content-type') || ''
    return res.ok && ct.startsWith('image')
  } catch { return false }
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  const started = Date.now()
  const sources = {
    curated: { status: 'ok', count: CURATED_PRODUCTS.length },
    aldi: { status: OFFLINE ? 'skipped' : 'pending', count: 0, note: null },
    coles: { status: OFFLINE ? 'skipped' : 'pending', count: 0, note: null },
  }

  const byKey = new Map()
  const add = (p) => {
    if (!p || !p.name) return false
    const k = dedupeKey(p)
    if (byKey.has(k)) return false
    byKey.set(k, p)
    return true
  }

  // 1) Curated foundation (always).
  for (const c of CURATED_PRODUCTS) {
    add({ ...c, sourceId: null, price: null, priceDisplay: null, unitPrice: null, image: null, url: null, barcode: null, live: false })
  }
  log(`curated base: ${CURATED_PRODUCTS.length} products`)

  if (!OFFLINE) {
    // 2) Live Aldi.
    try {
      let added = 0, failed = 0, fetched = 0
      for (const term of SEARCH_TERMS) {
        try {
          const items = await aldiSearch(term, 12)
          fetched += items.length
          for (const it of items) { const p = normalizeAldi(it); if (p && add(p)) added++ }
        } catch (e) { failed++; log(`  aldi "${term}" failed: ${e.message}`) }
        if (countStore(byKey, 'Aldi') >= PER_STORE_CAP) break
      }
      sources.aldi = liveSourceStatus(added, failed, fetched)
      log(`aldi live: +${added} products (${fetched} fetched, ${failed} failed) — Aldi total ${countStore(byKey, 'Aldi')}`)
    } catch (e) {
      sources.aldi = { status: 'error', count: 0, note: e.message }
      log(`aldi live FAILED: ${e.message} (continuing with curated)`)
    }

    // 3) Live Coles. Coles sits behind Incapsula and typically 403s every
    // request, so a short circuit-breaker stops the sweep early instead of
    // burning minutes on retries that cannot succeed.
    try {
      let added = 0, failed = 0, fetched = 0, consecutive = 0
      for (const term of SEARCH_TERMS) {
        try {
          const j = await colesSearch(term, 0)
          const results = j.results || []
          fetched += results.length
          for (const it of results) { const p = normalizeColes(it); if (p && add(p)) added++ }
          consecutive = 0
        } catch (e) {
          failed++
          consecutive++
          log(`  coles "${term}" failed: ${e.message}`)
          if (consecutive >= 5) {
            log(`  coles: ${consecutive} consecutive failures — aborting Coles sweep (bot-blocked)`)
            break
          }
        }
        if (countStore(byKey, 'Coles') >= PER_STORE_CAP) break
      }
      sources.coles = liveSourceStatus(added, failed, fetched)
      log(`coles live: +${added} products (${fetched} fetched, ${failed} failed) — Coles total ${countStore(byKey, 'Coles')}`)
    } catch (e) {
      sources.coles = { status: 'error', count: 0, note: e.message }
      log(`coles live FAILED: ${e.message} (continuing with curated)`)
    }
  }

  // 4) Enforce per-store caps (keep curated + first-seen live).
  const products = capPerStore([...byKey.values()], PER_STORE_CAP + 40)

  // 5) Stable ids + sort for a tidy, diffable file.
  products.sort((a, b) =>
    a.store.localeCompare(b.store) || a.name.localeCompare(b.name) || (a.brand || '').localeCompare(b.brand || ''))
  products.forEach((p, i) => { p.id = `sc-${i + 1}` })

  const storeCounts = {}
  for (const p of products) storeCounts[p.store] = (storeCounts[p.store] || 0) + 1

  const out = {
    generatedAt: new Date().toISOString(),
    schema: 1,
    note: 'Bundled supermarket catalog. Curated core + best-effort live Aldi/Coles enrichment. Woolworths & Tong Li are curated-only (no live source).',
    sources,
    storeCounts,
    total: products.length,
    products,
  }

  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(out, null, 1))
  const kb = (Buffer.byteLength(JSON.stringify(out)) / 1024).toFixed(1)
  log(`\nwrote ${OUT}`)
  log(`total ${products.length} products (${kb} KB) — ${JSON.stringify(storeCounts)}`)
  log(`sources: ${JSON.stringify(sources)}`)
  log(`done in ${((Date.now() - started) / 1000).toFixed(1)}s`)
}

function countStore(map, store) {
  let n = 0
  for (const p of map.values()) if (p.store === store) n++
  return n
}

// Honest per-source status for the live enrichment feeds. `added` is the number
// of *live* products actually merged in (not the store's total), so the metadata
// never claims a blocked/empty source succeeded.
function liveSourceStatus(added, failed, totalFetched) {
  if (added > 0) return { status: 'ok', count: added, note: null }
  if (failed > 0 && added === 0 && totalFetched === 0)
    return { status: 'error', count: 0, note: `${failed} request(s) failed — endpoint unreachable or bot-blocked` }
  if (failed > 0) return { status: 'partial', count: added, note: `${failed} request(s) failed` }
  return { status: 'empty', count: 0, note: 'endpoint responded but returned no available products' }
}

// Keep at most `cap` per store, preferring curated + live over excess.
function capPerStore(products, cap) {
  const per = {}
  const out = []
  for (const p of products) {
    per[p.store] = per[p.store] || 0
    if (per[p.store] < cap) { per[p.store]++; out.push(p) }
  }
  return out
}

main().catch((e) => { console.error(e); process.exit(1) })