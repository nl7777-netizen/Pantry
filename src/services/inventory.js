// Central inventory operations: qty changes, auto shopping suggestions, restocking.
import { db, uid } from '../db/db.js'
import { repairShoppingName } from '../db/shoppingRepair.js'
import { matchIcon } from '../data/iconMatcher.js'
import { todayStr } from '../utils/freshness.js'

const norm = (s) => String(s || '').toLowerCase().trim()

/** Round to 2 decimals (quantities may be fractional: 1.5 kg, 750 mL…). */
const roundQty = (n) => Math.max(0, Math.round((Number(n) || 0) * 100) / 100)

/** Add an item to the shopping list if not already present (by catalogId or name). */
export async function ensureShoppingEntry({ catalogId, name, qty = 1, unit = 'pcs', iconId, category, zoneId, auto = false }) {
  if (catalogId) {
    const existing = await db.shopping.where('catalogId').equals(catalogId).first()
    if (existing) {
      // A checked (bought) entry for the same product: re-arm it instead of duplicating.
      if (existing.checked) {
        // Stamp updatedAt so the gist merge tie-break (updatedAt || createdAt)
        // keeps this re-arm instead of an older checked-state row from another
        // device — without it, checking items off flip-flops across devices.
        await db.shopping.update(existing.id, { checked: false, updatedAt: Date.now() })
        return { ...existing, checked: false }
      }
      return existing
    }
  }
  // norm() is null-safe: a legacy row with a missing/non-string name (planted
  // by an old bundle or a malformed gist/backup import) must never crash the
  // dedupe scan and make every add fail silently.
  const byName = await db.shopping
    .filter((s) => !s.checked && norm(s.name) === norm(name))
    .first()
  if (byName) return byName
  const entry = {
    id: uid(),
    catalogId: catalogId || null,
    name: String(name || '').trim() || 'Item',
    qty,
    unit,
    iconId: iconId || matchIcon(name, category) || 'box',
    tint: '',
    category: category || null,
    zoneId: zoneId || 'pantry',
    checked: false,
    auto,
    createdAt: Date.now(),
  }
  await db.shopping.add(entry)
  return entry
}

/**
 * Change an item's quantity. When stock hits 0 (or drops below lowStock) an
 * auto shopping entry is created. Returns {item, shoppingAdded}.
 */
export async function changeQty(itemId, nextQty, { markOpened = false } = {}) {
  const item = await db.items.get(itemId)
  if (!item) throw new Error('Item not found')
  const qty = roundQty(nextQty)
  const patch = { qty, updatedAt: Date.now() }
  if (markOpened && qty > 0) patch.opened = true
  await db.items.update(itemId, patch)
  const updated = { ...item, ...patch }

  let shoppingAdded = null
  const low = Number(item.lowStock) > 0 ? Number(item.lowStock) : 1
  if (qty === 0 || (qty < low && qty > 0 && low > 1)) {
    shoppingAdded = await ensureShoppingEntry({
      catalogId: item.catalogId,
      name: item.name,
      qty: Math.max(1, roundQty(qty === 0 ? 1 : low - qty)),
      unit: item.unit,
      iconId: item.iconId,
      category: null,
      zoneId: item.zoneId,
      auto: true,
    })
  }
  return { item: updated, shoppingAdded }
}

/** Delete an item, leaving a tombstone so Gist sync propagates the deletion. */
export async function deleteItem(item) {
  await db.tombstones.put({ id: item.id, coll: 'items', at: Date.now() })
  await db.items.delete(item.id)
}

/**
 * Clear the entire pantry (every stock item) and the whole shopping list in
 * one transaction. Every removed row is tombstoned so Gist sync propagates
 * the clear instead of resurrecting rows on other devices. Product catalog,
 * zones, receipts and settings are kept. Returns {items, shopping} counts.
 */
export async function clearPantryAndShopping() {
  const removed = { items: 0, shopping: 0 }
  await db.transaction('rw', [db.items, db.shopping, db.tombstones], async () => {
    const [items, shopping] = await Promise.all([db.items.toArray(), db.shopping.toArray()])
    removed.items = items.length
    removed.shopping = shopping.length
    if (items.length || shopping.length) {
      const at = Date.now()
      await db.tombstones.bulkPut([
        ...items.map((r) => ({ id: r.id, coll: 'items', at })),
        ...shopping.map((r) => ({ id: r.id, coll: 'shopping', at })),
      ])
    }
    await db.items.clear()
    await db.shopping.clear()
  })
  return removed
}

/**
 * "Restock purchased items": move every checked shopping entry back into its
 * default zone as a live inventory item.
 */
export async function restockPurchased() {
  const checked = await db.shopping.filter((s) => s.checked).toArray()
  if (!checked.length) return { restored: 0 }
  let restored = 0
  await db.transaction('rw', [db.items, db.shopping, db.tombstones, db.catalog], async () => {
    for (const s of checked) {
      let cat = s.catalogId ? await db.catalog.get(s.catalogId) : null
      // Heal legacy nameless rows before copying them into items — otherwise
      // the corruption propagates and breaks the inventory search filter.
      repairShoppingName(s, cat ? [cat] : [])
      const zoneId = cat?.zone || s.zoneId || 'pantry'
      const iconId = cat?.iconId || s.iconId || matchIcon(s.name, cat?.category) || 'box'
      const unit = cat?.unit || s.unit || 'pcs'
      await upsertStockRow({
        catalogId: s.catalogId || null,
        name: s.name,
        iconId,
        tint: cat?.tint || s.tint || '',
        thumb: cat?.thumb || null,
        qty: s.qty > 0 ? s.qty : 1,
        unit,
        zoneId,
        shelfId: null,
        purchaseDate: todayStr(0),
        expiryDate: cat ? todayStr(cat.shelfLifeUnopenedDays || 30) : '',
        opened: false,
        lowStock: 1,
        notes: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      if (cat) await db.catalog.update(cat.id, { lastUsed: Date.now(), updatedAt: Date.now() })
      await db.tombstones.put({ id: s.id, coll: 'shopping', at: Date.now() })
      await db.shopping.delete(s.id)
      restored++
    }
  })
  return { restored }
}

/** Save (or upsert) a catalog record; returns it. */
export async function saveCatalogRecord(rec) {
  const now = Date.now()
  const existing = rec.id ? await db.catalog.get(rec.id) : null
  const record = {
    id: rec.id || uid(),
    barcode: rec.barcode || '',
    brand: rec.brand || '',
    store: rec.store ?? existing?.store ?? '',
    name: rec.name || 'Product',
    unit: rec.unit || 'pcs',
    packSize: rec.packSize || '',
    // Legacy field — preserve old values on re-saves instead of wiping them.
    category: rec.category || existing?.category || '',
    iconId: rec.iconId || matchIcon(rec.name, rec.category) || 'box',
    tint: rec.tint || '',
    // Keep an already-saved photo when the incoming record has none — a
    // re-scan (OFF hit or AI pass without an image) must not wipe it.
    thumb: rec.thumb ?? existing?.thumb ?? null,
    zone: rec.zone || rec.storageZone || 'pantry',
    shelfLifeUnopenedDays: Number(rec.shelfLifeUnopenedDays) || 30,
    shelfLifeOpenedDays: Number(rec.shelfLifeOpenedDays) || 3,
    url: rec.url || '',
    source: rec.source || '',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastUsed: now,
  }
  if (rec.barcode) {
    // merge into an existing same-barcode record to avoid duplicates
    const dup = await db.catalog.where('barcode').equals(String(rec.barcode)).first()
    if (dup && dup.id !== record.id) {
      // Same barcode: fold into the existing row. Keep whichever photo exists —
      // an image-less re-scan must not erase the one already on the row.
      const merged = { ...dup, ...record, id: dup.id, createdAt: dup.createdAt, thumb: record.thumb ?? dup.thumb }
      await db.catalog.put(merged)
      return merged
    }
  }
  await db.catalog.put(record)
  return record
}

/** Find a catalog record by exact (normalized) product name. */
export async function findCatalogByName(name) {
  const n = norm(name)
  if (!n) return null
  return (await db.catalog.filter((c) => norm(c.name) === n).first()) || null
}

/**
 * Add receipt lines to stock. Each line is matched against the catalog by
 * name (reusing zone/unit/shelf life); unmatched lines become plain items.
 * Returns the number of items added.
 */
export async function addReceiptLinesToStock(lines, zoneId = 'pantry') {
  let added = 0
  await db.transaction('rw', [db.items, db.catalog], async () => {
    for (const l of lines || []) {
      if (!l.name) continue
      const cat = await findCatalogByName(l.name)
      await upsertStockRow({
        catalogId: cat?.id || null,
        name: cat?.name || l.name,
        iconId: cat?.iconId || matchIcon(l.name, cat?.category) || 'box',
        tint: cat?.tint || '',
        thumb: cat?.thumb || null,
        qty: l.qty > 0 ? l.qty : 1,
        unit: cat?.unit || l.unit || 'pcs',
        zoneId: cat?.zone || zoneId,
        shelfId: null,
        price: l.price ? Number(l.price) : null,
        purchaseDate: todayStr(0),
        expiryDate: cat ? todayStr(cat.shelfLifeUnopenedDays || 30) : '',
        opened: false,
        lowStock: 1,
        notes: l.price ? `Receipt price: ${l.price}` : '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      if (cat) await db.catalog.update(cat.id, { lastUsed: Date.now() })
      added++
    }
  })
  return added
}

/** Find the stock row a new add should merge into (same product). */
async function findStockMatch(catalogId, name, unit) {
  if (catalogId) {
    const byCat = await db.items.filter((i) => i.catalogId === catalogId).first()
    if (byCat) return byCat
  }
  const n = norm(name)
  if (!n) return null
  return (await db.items.filter((i) => norm(i.name) === n && i.unit === unit).first()) || null
}

/**
 * Add stock, merging into an existing row for the same product instead of
 * stacking duplicate tiles. The merged row sums the quantity and keeps the
 * later expiry date. Returns the stored row plus a `merged` flag.
 */
export async function upsertStockRow(fields) {
  const existing = await findStockMatch(fields.catalogId, fields.name, fields.unit)
  if (existing) {
    const patch = {
      qty: roundQty(Number(existing.qty || 0) + Number(fields.qty || 0)),
      purchaseDate: fields.purchaseDate || existing.purchaseDate || todayStr(0),
      updatedAt: Date.now(),
    }
    const cur = existing.expiryDate || ''
    const next = fields.expiryDate || ''
    if (next > cur) patch.expiryDate = next
    await db.items.update(existing.id, patch)
    return { ...existing, ...patch, merged: true }
  }
  const row = { ...fields, id: uid() }
  await db.items.add(row)
  return { ...row, merged: false }
}

/** Reverse a deleteItem() — re-insert the row and drop its tombstone. */
export async function undoDeleteItem(item) {
  await db.tombstones.delete(item.id)
  await db.items.put(item)
}

/** Add receipt lines to the shopping list (deduped). Returns lines processed. */
export async function addReceiptLinesToShopping(lines) {
  let n = 0
  for (const l of lines || []) {
    if (!l.name) continue
    const cat = await findCatalogByName(l.name)
    await ensureShoppingEntry({
      catalogId: cat?.id || null,
      name: l.name,
      qty: l.qty > 0 ? l.qty : 1,
      unit: cat?.unit || l.unit || 'pcs',
      iconId: cat?.iconId,
      category: cat?.category,
      zoneId: cat?.zone,
      auto: false,
    })
    n++
  }
  return n
}
