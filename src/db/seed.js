import { db, DEFAULT_ZONES, uid, setSettings, getSettings, sanitizeZoneState } from './db.js'
import { repairShoppingNames } from './shoppingRepair.js'
import { todayStr } from '../utils/freshness.js'
import { matchIcon } from '../data/iconMatcher.js'
import householdSeed from '../data/household-seed.json'

/**
 * The baked-in household pantry that ships with this build (see
 * src/data/household-seed.json). Accepts either a backup-export wrapper
 * ({ app:'pantry', data:{...} }) or a bare { zones, catalog, items, shopping }
 * object. Returns the data object, or null when there is nothing to seed,
 * in which case the app falls back to the demo data below.
 */
function householdData() {
  const seed = householdSeed
  const d = seed && seed.app === 'pantry' && seed.data ? seed.data : seed
  if (!d || typeof d !== 'object') return null
  const hasData = ['catalog', 'items', 'shopping'].some(
    (k) => Array.isArray(d[k]) && d[k].length > 0
  )
  return hasData ? d : null
}

/**
 * Seed the DB from the baked-in household pantry (first launch only). Returns
 * true when household data was written. Enforces the same invariants as Gist
 * sync and backup-restore (three-zone state, named shopping rows) so a stale
 * or hand-edited seed can never reintroduce removed zones or nameless rows.
 */
async function loadHouseholdSeed() {
  const d = householdData()
  if (!d) return false
  const data = { ...d }
  sanitizeZoneState(data) // always yields the three canonical zones
  repairShoppingNames(data.shopping, data.catalog || [])
  await db.transaction('rw', [db.zones, db.catalog, db.items, db.shopping], async () => {
    await db.zones.clear()
    await db.catalog.clear()
    await db.items.clear()
    await db.shopping.clear()
    await db.zones.bulkPut(data.zones)
    if (Array.isArray(data.catalog) && data.catalog.length) await db.catalog.bulkPut(data.catalog)
    if (Array.isArray(data.items) && data.items.length) await db.items.bulkPut(data.items)
    if (Array.isArray(data.shopping) && data.shopping.length) await db.shopping.bulkPut(data.shopping)
  })
  return true
}

/**
 * localStorage marker set by Settings → Danger zone → "Delete all local data".
 * That wipe deletes the database itself (including the `seeded` flag below),
 * so without this marker the next launch would treat the empty DB as a first
 * run and load the household/demo pantry straight back — making the wipe look
 * like it did nothing. Set before the wipe, checked by seedIfEmpty(). Never
 * cleared automatically: an intentional wipe stays a wipe. To bring the
 * household data back afterwards, import a JSON backup.
 */
export const WIPED_FLAG = 'pantry:wiped'

/** True when the user explicitly wiped this device's database. */
export function isWiped() {
  try {
    return localStorage.getItem(WIPED_FLAG) === '1'
  } catch {
    return false
  }
}

/**
 * First-launch demo data so the app feels alive immediately.
 * Runs at most once per device: the `seeded` settings flag (not "has items")
 * is the gate, so a user who cleared the demo data never gets it back —
 * re-seeding would resurrect intentionally deleted rows and duplicate the
 * demo catalog by barcode on every restart.
 *
 * When this build ships a baked-in household pantry (household-seed.json with
 * real data), that loads first and the demo data below is skipped.
 */
export async function seedIfEmpty() {
  // An explicit "Delete all local data" wipe must not be undone by first-run
  // seeding — the user asked for an empty app, not a fresh install.
  if (isWiped()) return
  const st = await getSettings()
  if (st?.seeded) return
  const hasItems = await db.items.count()
  if (hasItems > 0) return

  // Prefer the baked-in household pantry so a fresh device opens to the
  // household's real data with no setup, no account and no sync. Falls through
  // to the demo data below when this build ships without one.
  if (await loadHouseholdSeed()) {
    await setSettings({ seeded: true })
    return
  }

  const hasZones = await db.zones.count()
  if (hasZones === 0) await db.zones.bulkPut(DEFAULT_ZONES)

  const mkCatalog = (o) => ({
    id: uid(),
    barcode: o.barcode || '',
    brand: o.brand || '',
    name: o.name,
    store: o.store || '',
    unit: o.unit || 'pcs',
    packSize: o.packSize || '',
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
    mkCatalog({ name: 'Full Cream Milk 2L', brand: 'Devondale', store: 'Woolworths', unit: 'L', packSize: '2 L', zone: 'fridge', unopened: 10, opened: 3, barcode: '9012345670001' }),
    mkCatalog({ name: 'Free Range Eggs 12-pack', brand: 'Mildown', store: 'Woolworths', unit: 'pack', packSize: '12 pcs', zone: 'fridge', unopened: 21, opened: 10, barcode: '9012345670002' }),
    mkCatalog({ name: 'Chicken Breast Fillets 500g', brand: 'Inghams', store: 'Woolworths', unit: 'g', packSize: '500 g', zone: 'fridge', unopened: 3, opened: 1, barcode: '9012345670003' }),
    mkCatalog({ name: 'Baby Spinach 200g', store: 'Woolworths', unit: 'g', packSize: '200 g', zone: 'fridge', unopened: 7, opened: 3, barcode: '9012345670004' }),
    mkCatalog({ name: 'Mature Cheddar Block 250g', brand: 'Bega', store: 'Woolworths', unit: 'g', packSize: '250 g', zone: 'fridge', unopened: 30, opened: 10, barcode: '9012345670005' }),
    mkCatalog({ name: 'Tomato Sauce 525g', store: 'Woolworths', unit: 'g', packSize: '525 g', zone: 'pantry', unopened: 365, opened: 90, barcode: '9012345670006' }),
    mkCatalog({ name: 'Vegemite 250g', brand: 'Bega', store: 'Woolworths', iconId: 'jam', unit: 'g', packSize: '250 g', zone: 'pantry', unopened: 720, opened: 180, barcode: '9012345670007' }),
    mkCatalog({ name: 'Tim Tams 190g', brand: "Arnott's", store: 'Woolworths', iconId: 'cookie', unit: 'g', packSize: '190 g', zone: 'pantry', unopened: 365, opened: 30, barcode: '9012345670008' }),
    // Coles
    mkCatalog({ name: 'Basmati Rice 2kg', store: 'Coles', unit: 'kg', packSize: '2 kg', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670009' }),
    mkCatalog({ name: 'Spaghetti 500g', brand: 'Barilla', store: 'Coles', unit: 'g', packSize: '500 g', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670010' }),
    mkCatalog({ name: 'Extra Virgin Olive Oil 750mL', brand: 'La Tour', store: 'Coles', unit: 'mL', packSize: '750 mL', zone: 'pantry', unopened: 540, opened: 365, barcode: '9012345670011' }),
    mkCatalog({ name: 'Frozen Peas 1kg', brand: 'Green Valley', store: 'Coles', unit: 'kg', packSize: '1 kg', zone: 'freezer', unopened: 365, opened: 180, barcode: '9012345670012' }),
    // Aldi
    mkCatalog({ name: 'Greek Style Yoghurt 500g', brand: 'Milbona', store: 'Aldi', unit: 'g', packSize: '500 g', zone: 'fridge', unopened: 14, opened: 5, barcode: '9012345670013' }),
    mkCatalog({ name: 'Frozen Mixed Berries 750g', store: 'Aldi', unit: 'g', packSize: '750 g', zone: 'freezer', unopened: 365, opened: 7, barcode: '9012345670014' }),
    // Tong Li (Asian grocer)
    mkCatalog({ name: 'Light Soy Sauce 500mL', brand: 'Pearl River Bridge', store: 'Tong Li', unit: 'mL', packSize: '500 mL', zone: 'pantry', unopened: 720, opened: 180, barcode: '9012345670015' }),
    mkCatalog({ name: 'Oyster Sauce 500g', brand: 'Lee Kum Kee', store: 'Tong Li', unit: 'g', packSize: '500 g', zone: 'pantry', unopened: 540, opened: 180, barcode: '9012345670016' }),
    mkCatalog({ name: 'Dried Rice Noodles 400g', store: 'Tong Li', unit: 'g', packSize: '400 g', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670017' }),
    mkCatalog({ name: 'Jasmine Rice 5kg', store: 'Tong Li', unit: 'kg', packSize: '5 kg', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670018' }),
    mkCatalog({ name: 'Dried Shiitake Mushrooms 100g', store: 'Tong Li', unit: 'g', packSize: '100 g', zone: 'pantry', unopened: 365, opened: 180, barcode: '9012345670019' }),
    // Loose produce (sold everywhere)
    mkCatalog({ name: 'Bananas', unit: 'pcs', zone: 'pantry', unopened: 7, opened: 4 }),
    mkCatalog({ name: 'Tomatoes', unit: 'pcs', zone: 'pantry', unopened: 10, opened: 5 }),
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
    item(catalog[0], 2, 'fridge', 5), // milk — amber
    item(catalog[1], 1, 'fridge', 18),
    item(catalog[2], 500, 'fridge', 2, { notes: 'Buy for Sunday roast' }), // amber
    item(catalog[3], 200, 'fridge', 3), // amber
    item(catalog[4], 250, 'fridge', 12, { opened: true }),
    item(catalog[5], 525, 'pantry', 300), // tomato sauce
    item(catalog[6], 250, 'pantry', 700), // vegemite
    item(catalog[7], 190, 'pantry', 300), // tim tams
    item(catalog[8], 2, 'pantry', 300), // basmati rice
    item(catalog[9], 500, 'pantry', 500), // spaghetti
    item(catalog[10], 750, 'pantry', 400), // olive oil
    item(catalog[11], 1, 'freezer', 180), // frozen peas
    item(catalog[12], 500, 'fridge', 9), // greek yoghurt
    item(catalog[13], 750, 'freezer', 200), // frozen berries
    item(catalog[14], 500, 'pantry', 600), // soy sauce
    item(catalog[15], 500, 'pantry', 400), // oyster sauce
    item(catalog[16], 400, 'pantry', 300), // rice noodles
    item(catalog[17], 5, 'pantry', 300), // jasmine rice
    item(catalog[18], 100, 'pantry', 300), // shiitake mushrooms
    item(catalog[19], 6, 'pantry', 4), // bananas — amber
    item(catalog[20], 4, 'pantry', -2, { notes: 'Check the date' }), // tomatoes — expired, red
  ]
  await db.items.bulkPut(items)

  await db.shopping.bulkPut([
    { id: uid(), name: 'Coffee Beans', qty: 1, unit: 'pack', iconId: 'coffee', tint: '', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
    { id: uid(), name: 'Sourdough Bread', qty: 1, unit: 'pcs', iconId: 'bread', tint: '', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
    { id: uid(), name: 'Lemons', qty: 3, unit: 'pcs', iconId: 'lemon', tint: '', zoneId: 'pantry', catalogId: null, checked: false, auto: false, createdAt: Date.now() },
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
