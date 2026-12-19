// Receipt parsing: extract product lines from a receipt photo via vision AI.
import { callVision, parseJsonLoose } from './providers.js'
import { UNIT_IDS } from '../../utils/units.js'

const RECEIPT_PROMPT = `You are a grocery receipt parser. Extract every PRODUCT line from this receipt photo.
Rules:
- The receipt is most likely from an Australian supermarket (Woolworths, Coles, Aldi or Tong Li); prices are in AUD.
- Keep product names as printed, in Australian English.
- Include only purchased products (name, quantity, unit, unit price). Ignore totals, tax, discounts, payment method, tips, store name/header, dates, and barcodes.
- Quantity: numeric. Unit: one of ${UNIT_IDS.join(', ')}.
- Price: the unit price in the receipt's currency (number, no symbol). 0 if not visible.
- If the receipt shows a total, put it in "total".
Respond with ONLY a valid JSON object, no markdown:
{"store":"","date":"","total":0,"lines":[{"name":"","qty":1,"unit":"pcs","price":0}]}`

/**
 * Extract product lines from a receipt image.
 * @param {object} o
 * @param {string} o.image compressed data URL (jpeg)
 * @param {object} o.settings app settings
 * @returns {Promise<{store: string, date: string, total: number, provider: string, lines: Array<{name, qty, unit, price}>}>}
 */
export async function extractReceipt({ image, settings }) {
  const { text, provider, fellBackFrom, fellBackError } = await callVision(settings, 'receipt', {
    image,
    prompt: RECEIPT_PROMPT,
    grounding: false,
  })
  const obj = parseJsonLoose(text)
  const lines = (obj?.lines || [])
    .map((l) => ({
      name: String(l.name || '').trim(),
      qty: Math.max(0, Math.round((Number(l.qty) || 0) * 100) / 100) || 1,
      unit: String(l.unit || 'pcs'),
      price: Math.round((Number(l.price) || 0) * 100) / 100,
    }))
    .filter((l) => l.name)
  if (!lines.length) throw new Error('No product lines found in this receipt. Try a clearer, straight-on photo.')
  return {
    store: String(obj.store || '').trim(),
    date: String(obj.date || '').trim(),
    total: Math.round((Number(obj.total) || 0) * 100) / 100,
    provider,
    fellBackFrom,
    fellBackError,
    lines,
  }
}
