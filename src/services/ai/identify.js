// Snap & Identify pipeline:
//   1. internal catalog (barcode / name) — zero API call when recognized
//   2. Open Food Facts barcode lookup (instant, free)
//   3. Vision AI (Gemini + Google Search grounding, or local LLM vision model)
//   4. optional Open Food Facts search enrichment for local LLM results
import { db } from '../../db/db.js'
import { offBarcode, offSearch } from '../offt.js'
import { callVision, parseJsonLoose, friendlyError, noProviderError, providerOrder } from './providers.js'
import { safeUrl } from '../../utils/safeUrl.js'
import { UNIT_IDS } from '../../utils/units.js'

const ZONES = 'fridge, freezer, pantry'
const ZONE_IDS = new Set(['fridge', 'freezer', 'pantry'])

const VISION_PROMPT = `You are a grocery product identification engine. Identify the EXACT product shown in this photo${' (use Google Search to verify the real-world product when available)'}.
Prefer Australian products and brands when the product is sold in Australia (e.g. Woolworths, Coles, Aldi and Tong Li house brands). Use Australian English spellings.
Extract: exact brand, full product name, pack size / net weight, typical storage zone, and typical shelf life in days (unopened and after opening).
If you find the product online, include its URL.
Respond with ONLY a valid JSON object, no markdown:
{"brand":"","name":"","packSize":"","unit":"${UNIT_IDS.join('|')}","storageZone":"one of: ${ZONES}","shelfLifeUnopenedDays":30,"shelfLifeOpenedDays":3,"url":"","confidence":0.8,"notes":""}`

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Check the internal catalog first — instant, offline, zero API cost. */
export async function findInCatalog({ barcode, brand, name }) {
  if (barcode) {
    const byCode = await db.catalog.where('barcode').equals(String(barcode)).first()
    if (byCode) return { match: byCode, how: 'barcode' }
  }
  const all = await db.catalog.toArray()
  const n = norm(name)
  const b = norm(brand)
  if (n) {
    // exact-ish name match
    const hit = all.find((c) => norm(c.name) === n || (b && norm(c.brand) === b && norm(c.name).includes(n)))
    if (hit) return { match: hit, how: 'name' }
    // strong substring match (both directions)
    const partial = all.find((c) => (n.length >= 6 && norm(c.name).includes(n)) || (norm(c.name).length >= 6 && n.includes(norm(c.name))))
    if (partial) return { match: partial, how: 'name' }
  }
  return null
}

/**
 * Barcode-only lookup (no photo needed): internal catalog → Open Food Facts.
 * Throws a friendly error when nothing matches so the UI can suggest a photo.
 */
export async function lookupBarcode(code, onStep = () => {}) {
  onStep('catalog')
  const found = await findInCatalog({ barcode: code })
  if (found) {
    onStep('done')
    return { product: { ...found.match }, source: 'Internal catalog (recognized)', fromCatalog: true }
  }
  onStep('off')
  const off = await offBarcode(code)
  if (off) {
    onStep('done')
    return { product: { ...off }, source: 'Open Food Facts (barcode)', fromCatalog: false }
  }
  throw new Error(`No match for barcode “${code}”. Add a photo so the AI can identify it.`)
}

/**
 * Run the full identification pipeline.
 * @param {object} o
 * @param {string} o.image compressed data URL (jpeg)
 * @param {string} [o.barcode] optional scanned barcode
 * @param {object} o.settings app settings
 * @param {(step: string) => void} [o.onStep] progress callback
 * @returns {Promise<{product: object, source: string, fromCatalog: boolean}>}
 */
export async function identifyProduct({ image, barcode, settings, onStep = () => {} }) {
  // 1) internal catalog
  onStep('catalog')
  const found = await findInCatalog({ barcode })
  if (found) {
    onStep('done')
    return { product: { ...found.match }, source: 'Internal catalog (recognized)', fromCatalog: true }
  }

  // 2) Open Food Facts barcode
  if (barcode) {
    onStep('off')
    const off = await offBarcode(barcode)
    if (off) {
      onStep('done')
      return { product: { ...off }, source: 'Open Food Facts (barcode)', fromCatalog: false }
    }
  }

  // 3) Vision AI with grounding (Gemini) — routing + fallback handled by callVision
  onStep('ai')
  const order = providerOrder(settings, 'identify')
  const useGrounding = order.includes('gemini')
  const { text, provider, grounded, fellBackFrom, fellBackError } = await callVision(settings, 'identify', {
    image,
    prompt: VISION_PROMPT,
    grounding: useGrounding,
  })
  const obj = parseJsonLoose(text)
  if (!obj || !obj.name) throw new Error('AI returned an unreadable product description')

  const product = {
    barcode: barcode || '',
    brand: obj.brand || '',
    name: obj.name,
    packSize: obj.packSize || '',
    unit: obj.unit || 'pcs',
    storageZone: ZONE_IDS.has(obj.storageZone) ? obj.storageZone : 'pantry',
    shelfLifeUnopenedDays: Number(obj.shelfLifeUnopenedDays) || 30,
    shelfLifeOpenedDays: Number(obj.shelfLifeOpenedDays) || 3,
    // The model (and OFF enrichment below) can return anything here; only
    // absolute http(s) URLs survive — SnapFlow renders this as an href.
    url: safeUrl(obj.url),
    notes: obj.notes || '',
    confidence: Number(obj.confidence) || 0,
  }

  // 4) enrich local LLM results via Open Food Facts search
  if (provider === 'lm') {
    onStep('off-enrich')
    const results = await offSearch(`${product.brand} ${product.name}`.trim(), 3)
    const best = results.find((r) => norm(r.name).includes(norm(product.name).slice(0, 12))) || results[0]
    if (best) {
      if (!product.url) product.url = safeUrl(best.url)
      if (!product.packSize && best.packSize) product.packSize = best.packSize
      product.offImage = best.image
      product.source = 'Local AI vision + Open Food Facts'
      return { product, source: product.source, fromCatalog: false, provider, fellBackFrom, fellBackError }
    }
  }

  onStep('done')
  return {
    product,
    source:
      provider === 'gemini'
        ? grounded
          ? 'Gemini + Google Search'
          : 'Gemini vision'
        : 'Local AI vision',
    fromCatalog: false,
    provider,
    fellBackFrom,
    fellBackError,
  }
}
