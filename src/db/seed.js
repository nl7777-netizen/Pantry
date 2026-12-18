import { db, DEFAULT_ZONES, uid, setSettings, getSettings } from './db.js'
import { todayStr } from '../utils/freshness.js'
import { matchIcon, suggestCategory } from '../data/iconMatcher.js'

/**
 * First-launch demo data so the app feels alive immediately.
 * Runs at most once per device: the `seeded` settings flag (not "has items")
 * is the gate, so a user who cleared the demo data never gets it back —
 * re-seeding would resurrect intentionally deleted rows and duplicate the
 * demo catalog by barcode on every restart.
 */
export async function seedIfEmpty() {
  const st = await getSettings()
  if (st?.seeded) return
  const hasItems = await db.items.count()
  const hasZones = await db.zones.count()
  if (hasItems > 0) return
  if (hasZones === 0) await db.zones.bulkPut(DEFAULT_ZONES)

  const mkCatalog = (o) => ({
    id: uid(),
    barcode: o.barcode || '',
    brand: o.brand || '',
    name: o.name,
    store: o.store || '',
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

  // Demo products from the supermarkets this household actually shops at:
  // Woolworths, Coles, Aldi and Tong Li (Asian grocer), plus loose produce.
  const catalog = [
    // Woolworths
    mkCatalog({ name: 'Full Cream Milk 2L', brand: 'Devondale', store: 'Woolworths', unit: 'L', packSize: '2 L', category: 'dairy', zone: 'fridge', unopened: 10, opened: 3, barcode: '9012345670001' }),
    mkCatalog({ name: 'Free Range Eggs 12-pack', brand: 'Mildown', store: 'Woolworths', unit: 'pack', packSize: '12 pcs', category: 'eggs', zone: 'fridge', unopened: 21, opened: 10, barcode: '9012345670002' }),
    mkCatalog({ name: 'Chicken Breast Fillets 500g', brand: 'Inghams', store: 'Woolworths', unit: 'g', packSize: '500 g', category: 'meat', zone: 'fridge', unopened: 3, opened: 1, barcode: '9012345670003' }),
    mkCatalog({ name: 'Baby Spinach 200g', store: 'Woolworths', unit: 'g', packSize: '200 g', category: 'produce', zone: 'fridge', unopened: 7, opened: 3, barcode: '9012345670004' }),
    mkCatalog({ name: 'Mature Cheddar Block 250g', brand: 'Bega', store: 'Woolworths', unit: 'g', packSize: '250 g', category: 'dairy', zone: 'fridge', unopened: 30, opened: 10, barcode: '9012345670005' }),
    mkCatalog({ name: 'Tomato Sauce 525g', store: 'Woolworths', unit: 'g', packSize: '525 g', category: 'sauces', zone: 'pantry', unopened: 365, opened: 90, barcode: '9012345670006' }),
    mkCatalog({ name: 'Vegemite 250g', brand: 'Bega', store: 'Woolworths', iconId: 'jam', unit: 'g', packSize: '250 g', category: 'sauces', zone: 'pantry', unopened: 720, opened: 180, barcode: '9012345670007' }),
    mkCatalog({ name: 'Tim Tams 190g', brand: "Arnott's", store: 'Woolworths', iconId: 'cookie', unit: 'g', packSize: '190 g', category: 'snacks', zone: 'pantry', unopened: 365, opened: 30, barcode: '9012345670008' }),
    // Coles
    mkCatalog({ name: 'Basmati Rice 2kg', store: 'Coles', unit: 'kg', packSize: '2 kg', category: 'staples', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670009' }),
    mkCatalog({ name: 'Spaghetti 500g', brand: 'Barilla', store: 'Coles', unit: 'g', packSize: '500 g', category: 'noodles', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670010' }),
    mkCatalog({ name: 'Extra Virgin Olive Oil 750mL', brand: 'La Tour', store: 'Coles', unit: 'mL', packSize: '750 mL', category: 'sauces', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670011' }),
    mkCatalog({ name: 'Frozen Peas 1kg', brand: 'Green Valley', store: 'Coles', unit: 'kg', packSize: '1 kg', category: 'frozen', zone: 'freezer', unopened: 365, opened: 180, barcode: '9012345670012' }),
    // Aldi
    mkCatalog({ name: 'Greek Style Yoghurt 500g', brand: 'Milbona', store: 'Aldi', unit: 'g', packSize: '500 g', category: 'dairy', zone: 'fridge', unopened: 14, opened: 5, barcode: '9012345670013' }),
    mkCatalog({ name: 'Frozen Mixed Berries 750g', store: 'Aldi', unit: 'g', packSize: '750 g', category: 'frozen', zone: 'freezer', unopened: 365, opened: 7, barcode: '9012345670014' }),
    // Tong Li (Asian grocer)
    mkCatalog({ name: 'Light Soy Sauce 500mL', brand: 'Pearl River Bridge', store: 'Tong Li', unit: 'mL', packSize: '500 mL', category: 'sauces', zone: 'pantry', unopened: 720, opened: 180, barcode: '9012345670015' }),
    mkCatalog({ name: 'Oyster Sauce 500g', brand: 'Lee Kum Kee', store: 'Tong Li', unit: 'g', packSize: '500 g', category: 'sauces', zone: 'pantry', unopened: 540, opened: 180, barcode: '9012345670016' }),
    mkCatalog({ name: 'Dried Rice Noodles 400g', store: 'Tong Li', unit: 'g', packSize: '400 g', category: 'noodles', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670017' }),
    mkCatalog({ name: 'Jasmine Rice 5kg', store: 'Tong Li', unit: 'kg', packSize: '5 kg', category: 'staples', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670018' }),
    mkCatalog({ name: 'Dried Shiitake Mushrooms 100g', store: 'Tong Li', unit: 'g', packSize: '100 g', category: 'staples', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670019' }),
    // Loose produce (sold everywhere)
    mkCatalog({ name: 'Bananas', unit: 'pcs', category: 'produce', zone: 'pantry', unopened: 7, opened: 4 }),
    mkCatalog({ name: 'Tomatoes', unit: 'pcs', category: 'produce', zone: 'pantry', unopened: 10, opened: 5 }),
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
    item(catalog[5], 1, 'pantry', 300), // tomato sauce
    item(catalog[6], 1, 'pantry', 700), // vegemite
    item(catalog[7], 1, 'pantry', 300), // tim tams
    item(catalog[8], 1, 'pantry', 300), // basmati rice
    item(catalog[9], 1, 'pantry', 500), // spaghetti
    item(catalog[10], 1, 'pantry', 400), // olive oil
    item(catalog[11], 1, 'freezer', 180), // frozen peas
    item(catalog[12], 1, 'fridge', 9), // greek yoghurt
    item(catalog[13], 1, 'freezer', 200), // frozen berries
    item(catalog[14], 1, 'pantry', 600), // soy sauce
    item(catalog[15], 1, 'pantry', 400), // oyster sauce
    item(catalog[16], 1, 'pantry', 300), // rice noodles
    item(catalog[17], 1, 'pantry', 300), // jasmine rice
    item(catalog[18], 1, 'pantry', 300), // shiitake mushrooms
    item(catalog[19], 6, 'pantry', 4), // bananas — amber
    item(catalog[20], 4, 'pantry', -2, { notes: 'Check the date' }), // tomatoes — expired, red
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

/** Remove all data from Settings ("Clear demo data" — the dialog clears everything). */
export async function clearDemoData() {
  await db.transaction('rw', [db.items, db.catalog, db.shopping, db.tombstones], async () => {
    // Tombstone every row we remove so Gist sync propagates the clear instead
    // of resurrecting the rows on other devices. (Previously this cleared the
    // tombstones table too, which is exactly what let deleted rows come back.)
    const [items, catalog, shopping] = await Promise.all([
      db.items.toArray(),
      db.catalog.toArray(),
      db.shopping.toArray(),
    ])
    const at = Date.now()
    await db.tombstones.bulkPut([
      ...items.map((r) => ({ id: r.id, coll: 'items', at })),
      ...catalog.map((r) => ({ id: r.id, coll: 'catalog', at })),
      ...shopping.map((r) => ({ id: r.id, coll: 'shopping', at })),
    ])
    await db.items.clear()
    await db.catalog.clear()
    await db.shopping.clear()
  })
}
