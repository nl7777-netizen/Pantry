// Open Food Facts — free product database for barcode lookups & search.
const BASE = 'https://world.openfoodfacts.org'
const FIELDS =
  'code,product_name,brands,quantity,categories_tags,image_front_url,image_url,stores,origins'

const timeout = (ms) =>
  new Promise((_, rej) => setTimeout(() => rej(new Error('Request timed out')), ms))

async function getJson(url, ms = 8000) {
  const res = await Promise.race([fetch(url), timeout(ms)])
  if (!res.ok) throw new Error(`Open Food Facts HTTP ${res.status}`)
  return res.json()
}

function normalize(p) {
  return {
    barcode: String(p.code || ''),
    brand: (p.brands || '').split(',')[0].trim(),
    name: p.product_name || '',
    packSize: p.quantity || '',
    category: (p.categories_tags || [])[0]?.replace(/^en:/, '') || '',
    image: p.image_front_url || p.image_url || '',
    url: `${BASE}/product/${p.code}`,
    source: 'Open Food Facts',
  }
}

/** Exact barcode lookup. Returns a normalized product or null. */
export async function offBarcode(barcode) {
  try {
    const j = await getJson(`${BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`)
    if (j.status !== 1 || !j.product) return null
    const p = normalize(j.product)
    return p.name ? p : null
  } catch {
    return null
  }
}

/** Free-text search. Returns up to `size` normalized products. */
export async function offSearch(query, size = 5) {
  try {
    // The legacy cgi/search.pl endpoint 503s for anonymous clients ("heavy
    // abuse by LLMs and scrapers"); api/v2/search works anonymously and
    // honours page_size (the old `size` param was ignored anyway).
    const url = `${BASE}/api/v2/search?search_terms=${encodeURIComponent(query)}&page_size=${size}&fields=${FIELDS}`
    const j = await getJson(url)
    return (j.products || []).filter((p) => p.product_name).map(normalize)
  } catch {
    return []
  }
}
