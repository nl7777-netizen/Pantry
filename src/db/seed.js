import { db, DEFAULT_ZONES, uid, setSettings } from './db.js'
import { todayStr } from '../utils/freshness.js'
import { matchIcon, suggestCategory } from '../data/iconMatcher.js'

/**
 * First-launch demo data so the app feels alive immediately.
 * Skipped if the user has already seeded (or imported) data.
 */
export async function seedIfEmpty() {
  const hasItems = await db.items.count()
  const hasZones = await db.zones.count()
  if (hasItems > 0) return
  if (hasZones === 0) await db.zones.bulkPut(DEFAULT_ZONES)

  const mkCatalog = (o) => ({
    id: uid(),
    barcode: o.barcode || '',
    brand: o.brand || '',
    name: o.name,
    unit: o.unit || 'pcs',
    packSize: o.packSize || '',
    category: o.category || suggestCategory(o.name),
    iconId: o.iconId || matchIcon(o.name, null) || 'box',
    tint: o.tint || '',
    thumb: null,
    zone: o.zone || 'pantry',
    shelfLifeUnopenedDays: o.unopened ?? 30,
    shelfLifeOpenedDays: o.opened ?? 5,
    url: o.url || '',
    source: 'Demo data',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastUsed: Date.now(),
  })

  const catalog = [
    mkCatalog({ name: 'Whole Milk', brand: 'Dairy Farm', unit: 'L', packSize: '1 L', category: 'dairy', zone: 'fridge', unopened: 10, opened: 3, barcode: '9012345670001' }),
    mkCatalog({ name: 'Free-Range Eggs (12)', brand: 'Happy Hen', unit: 'pack', packSize: '12 pcs', category: 'eggs', zone: 'fridge', unopened: 21, opened: 10, barcode: '9012345670002' }),
    mkCatalog({ name: 'Chicken Breast', brand: 'Farm Fresh', unit: 'g', packSize: '500 g', category: 'meat', zone: 'fridge', unopened: 3, opened: 1, barcode: '9012345670003' }),
    mkCatalog({ name: 'Baby Spinach', brand: 'Green Valley', unit: 'g', packSize: '200 g', category: 'produce', zone: 'fridge', unopened: 7, opened: 3, barcode: '9012345670004' }),
    mkCatalog({ name: 'Cheddar Cheese', brand: 'Alpine', unit: 'g', packSize: '250 g', category: 'dairy', zone: 'fridge', unopened: 30, opened: 10, barcode: '9012345670005' }),
    mkCatalog({ name: 'Greek Yogurt', brand: 'Olympus', unit: 'g', packSize: '500 g', category: 'dairy', zone: 'fridge', unopened: 14, opened: 5, barcode: '9012345670006' }),
    mkCatalog({ name: 'Bananas', unit: 'pcs', category: 'produce', zone: 'pantry', unopened: 7, opened: 4 }),
    mkCatalog({ name: 'Tomatoes', unit: 'pcs', category: 'produce', zone: 'pantry', unopened: 10, opened: 5 }),
    mkCatalog({ name: 'Basmati Rice', brand: 'Royal', unit: 'kg', packSize: '2 kg', category: 'staples', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670009' }),
    mkCatalog({ name: 'Spaghetti', brand: 'Pasta Fresca', unit: 'g', packSize: '500 g', category: 'noodles', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670010' }),
    mkCatalog({ name: 'Extra Virgin Olive Oil', brand: 'Oliva', unit: 'mL', packSize: '750 mL', category: 'sauces', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670011' }),
    mkCatalog({ name: 'Dried Lentils', unit: 'kg', packSize: '1 kg', category: 'staples', zone: 'pantry', unopened: 720, opened: 365, barcode: '9012345670012' }),
    mkCatalog({ name: 'Butter', brand: 'Alpine', unit: 'g', packSize: '250 g', category: 'dairy', zone: 'fridge', unopened: 45, opened: 14, barcode: '9012345670013' }),
    mkCatalog({ name: 'Frozen Peas', brand: 'Green Valley', unit: 'kg', packSize: '1 kg', category: 'frozen', zone: 'freezer', unopened: 365, opened: 180, barcode: '9012345670014' }),
    mkCatalog({ name: 'Ketchup', brand: 'Tomato Co', unit: 'mL', packSize: '500 mL', category: 'sauces', zone: 'pantry', unopened: 365, opened: 90, barcode: '9012345670015' }),
  ]
  await db.catalog.bulkPut(catalog)

  const item = (ci, qty, zone, expDays, extra = {}) => ({
    id: uid(),
    catalogId: ci.id,
    name: ci.name,
    iconId: ci.iconId,
    tint: ci.tint,
    thumb: ci.thumb,
    qty,
    unit: ci.unit,
    zoneId: zone,
    shelfId: null,
    purchaseDate: todayStr(-3),
    expiryDate: todayStr(expDays),
    opened: false,
    lowStock: 1,
    notes: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...extra,
  })

  const items = [
    item(catalog[0], 1, 'fridge', 5), // milk — amber
    item(catalog[1], 1, 'fridge', 18),
    item(catalog[2], 1, 'fridge', 2, { notes: 'Buy for Sunday roast' }), // amber
    item(catalog[3], 1, 'fridge', 3), // amber
    item(catalog[4], 1, 'fridge', 12, { opened: true }),
    item(catalog[5], 1, 'fridge', 9),
    item(catalog[6], 6, 'pantry', 4), // bananas — amber
    item(catalog[7], 4, 'pantry', 6),
    item(catalog[8], 1, 'pantry', 300),
    item(catalog[9], 1, 'pantry', 500),
    item(catalog[10], 1, 'pantry', 400),
    item(catalog[11], 1, 'pantry', 365),
    item(catalog[12], 1, 'fridge', 20),
    item(catalog[13], 1, 'freezer', 180),
    item(catalog[14], 1, 'pantry', -2, { notes: 'Check the date' }), // expired — red
  ]
  await db.items.bulkPut(items)

  await db.shopping.bulkPut([
    { id: uid(), name: 'Coffee Beans', qty: 1, unit: 'pack', iconId: 'coffee', tint: '', category: 'beverages', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
    { id: uid(), name: 'Sourdough Bread', qty: 1, unit: 'pcs', iconId: 'bread', tint: '', category: 'baking', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
    { id: uid(), name: 'Lemons', qty: 3, unit: 'pcs', iconId: 'lemon', tint: '', category: 'produce', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
  ])

  // merge, don't overwrite — a raw put() would wipe existing AI/sync settings
  await setSettings({ seeded: true })
}

/** Remove all demo data (and optionally all data) from Settings. */
export async function clearDemoData() {
  await db.transaction('rw', [db.items, db.catalog, db.shopping, db.tombstones], async () => {
    await db.items.clear()
    await db.catalog.clear()
    await db.shopping.clear()
    await db.tombstones.clear()
  })
}
