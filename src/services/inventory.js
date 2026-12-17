// Central inventory operations: qty changes, auto shopping suggestions, restocking.
import { db, uid } from '../db/db.js'
import { matchIcon } from '../data/iconMatcher.js'

/** Add an item to the shopping list if not already present (by catalogId or name). */
export async function ensureShoppingEntry({ catalogId, name, qty = 1, unit = 'pcs', iconId, category, zoneId, auto = false }) {
  if (catalogId) {
    const existing = await db.shopping.where('catalogId').equals(catalogId).first()
    if (existing && !existing.checked) return existing
  }
  const byName = await db.shopping
    .filter((s) => !s.checked && s.name.toLowerCase() === String(name).toLowerCase())
    .first()
  if (byName) return byName
  const entry = {
    id: uid(),
    catalogId: catalogId || null,
    name: String(name || 'Item'),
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
  const qty = Math.max(0, Math.round(nextQty))
  const patch = { qty, updatedAt: Date.now() }
  if (markOpened && qty > 0) patch.opened = true
  await db.items.update(itemId, patch)
  const updated = { ...item, ...patch }

  let shoppingAdded = null
  const low = Number(item.lowStock) > 0 ? Number(item.lowStock) : 1
  if (qty === 0 || (qty < low && qty > 0 && !item.opened && low > 1)) {
    shoppingAdded = await ensureShoppingEntry({
      catalogId: item.catalogId,
      name: item.name,
      qty: Math.max(1, qty === 0 ? 1 : low - qty),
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
      const zoneId = cat?.zone || s.zoneId || 'pantry'
      const iconId = cat?.iconId || s.iconId || matchIcon(s.name, cat?.category) || 'box'
      const unit = cat?.unit || s.unit || 'pcs'
      await db.items.add({
        id: uid(),
        catalogId: s.catalogId || null,
        name: s.name,
        iconId,
        tint: cat?.tint || s.tint || '',
        thumb: cat?.thumb || null,
        qty: s.qty > 0 ? s.qty : 1,
        unit,
        zoneId,
        shelfId: null,
        purchaseDate: new Date().toISOString().slice(0, 10),
        expiryDate: cat ? new Date(Date.now() + (cat.shelfLifeUnopenedDays || 30) * 86400000).toISOString().slice(0, 10) : '',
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
    name: rec.name || 'Product',
    unit: rec.unit || 'pcs',
    packSize: rec.packSize || '',
    category: rec.category || '',
    iconId: rec.iconId || matchIcon(rec.name, rec.category) || 'box',
    tint: rec.tint || '',
    thumb: rec.thumb ?? null,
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
      const merged = { ...dup, ...record, id: dup.id, createdAt: dup.createdAt }
      await db.catalog.put(merged)
      return merged
    }
  }
  await db.catalog.put(record)
  return record
}
