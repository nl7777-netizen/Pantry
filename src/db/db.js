import Dexie from 'dexie'
import { repairShoppingName } from './shoppingRepair.js'

export const db = new Dexie('PantryDB')

/** The only three storage zones the app supports (v3 simplification). */
export const DEFAULT_ZONES = [
  { id: 'fridge', name: 'Fridge', order: 0, kind: 'fridge' },
  { id: 'freezer', name: 'Freezer', order: 1, kind: 'freezer' },
  { id: 'pantry', name: 'Pantry', order: 2, kind: 'pantry' },
]

db.version(1).stores({
  zones: 'id, order',
  shelves: 'id, zoneId, order',
  catalog: 'id, barcode, name, updatedAt, lastUsed',
  items: 'id, catalogId, zoneId, expiryDate, updatedAt',
  shopping: 'id, catalogId, checked, createdAt',
  settings: 'key',
  tombstones: 'id, coll, at',
})

// v2: receipt history (scan/upload flow).
db.version(2).stores({
  receipts: 'id, createdAt',
})

// v3: simplify storage to exactly three zones — Fridge, Freezer, Pantry.
// Data-only migration (no schema change; the shelves table stays for
// sync/backup compatibility but is emptied and tombstoned):
//   • items / shopping / catalog rows in any other zone move to Pantry
//   • all shelves are deleted (item.shelfId cleared)
//   • extra zones are deleted
//   • tombstones are written for the deleted zones/shelves so a later Gist
//     sync cannot resurrect them.
db.version(3).upgrade(async (tx) => {
  const KEEP = new Set(['fridge', 'freezer', 'pantry'])
  const now = Date.now()
  await tx.table('zones').bulkPut(DEFAULT_ZONES)
  const extra = (await tx.table('zones').toArray()).filter((z) => !KEEP.has(z.id))
  await tx.table('items').toCollection().modify((i) => {
    if (!KEEP.has(i.zoneId)) {
      i.zoneId = 'pantry'
      i.updatedAt = now
    }
    i.shelfId = null // shelves no longer exist
  })
  await tx.table('shopping').toCollection().modify((s) => {
    if (!KEEP.has(s.zoneId)) s.zoneId = 'pantry'
  })
  await tx.table('catalog').toCollection().modify((c) => {
    if (c.zone && !KEEP.has(c.zone)) c.zone = 'pantry'
  })
  const shelves = await tx.table('shelves').toArray()
  await tx.table('shelves').clear()
  await tx.table('zones').delete(extra.map((z) => z.id))
  await tx.table('tombstones').bulkPut([
    ...extra.map((z) => ({ id: z.id, coll: 'zones', at: now })),
    ...shelves.map((s) => ({ id: s.id, coll: 'shelves', at: now })),
  ])
})

// v4: v3 only cleaned the device it ran on; a later Gist sync or a backup
// import could still resurrect old zone rows (remote-only ids had no local
// tombstone to block them). The three-zone rule is now an invariant enforced
// on every write path via sanitizeZoneState(); this migration clears any
// leftovers already sitting on this device and tombstones them.
db.version(4).upgrade(async (tx) => {
  const KEEP = new Set(DEFAULT_ZONES.map((z) => z.id))
  const now = Date.now()
  await tx.table('zones').bulkPut(DEFAULT_ZONES)
  const extra = (await tx.table('zones').toArray()).filter((z) => !KEEP.has(z.id))
  await tx.table('items').toCollection().modify((i) => {
    if (!KEEP.has(i.zoneId)) {
      i.zoneId = 'pantry'
      i.updatedAt = now
    }
  })
  await tx.table('shopping').toCollection().modify((s) => {
    if (!KEEP.has(s.zoneId)) s.zoneId = 'pantry'
  })
  await tx.table('catalog').toCollection().modify((c) => {
    if (c.zone && !KEEP.has(c.zone)) c.zone = 'pantry'
  })
  await tx.table('zones').delete(extra.map((z) => z.id))
  await tx.table('tombstones').bulkPut(
    extra.map((z) => ({ id: z.id, coll: 'zones', at: now }))
  )
})

// v5: a shopping row with a missing/non-string `name` used to make every
// add fail silently — ensureShoppingEntry's dedupe filter called
// .toLowerCase() on it — and could crash the shopping page render. The read
// and write paths are now defensive (see shoppingRepair.js); this migration
// heals rows already sitting on disk: recover the real name from the catalog
// when the row has a catalogId, else give it the visible 'Item' placeholder.
// Nothing is deleted, so a device holding the intact original of the same row
// can never lose data through this migration.
db.version(5).upgrade(async (tx) => {
  const catalog = await tx.table('catalog').toArray()
  await tx.table('shopping').toCollection().modify((s) => {
    repairShoppingName(s, catalog)
  })
})

/**
 * Enforce the three-zone invariant on a merged/imported sync payload.
 * `data` is the raw `{ zones, items, shopping, catalog, tombstones, ... }`
 * object; it is mutated in place: zone rows outside DEFAULT_ZONES are
 * dropped (and tombstoned so the deletion propagates), and items/shopping/
 * catalog rows that pointed at them are repointed to pantry.
 */
export function sanitizeZoneState(data) {
  const KEEP = new Set(DEFAULT_ZONES.map((z) => z.id))
  const now = Date.now()
  const zones = Array.isArray(data.zones) ? data.zones : []
  const removed = zones.filter((z) => !KEEP.has(z.id))
  data.zones = DEFAULT_ZONES.map((z) => ({ ...z }))
  if (!removed.length) return removed
  const ids = new Set(removed.map((z) => z.id))
  for (const coll of ['items', 'shopping']) {
    for (const row of data[coll] || []) {
      if (ids.has(row.zoneId)) {
        row.zoneId = 'pantry'
        if (row.updatedAt !== undefined) row.updatedAt = now
      }
    }
  }
  for (const row of data.catalog || []) {
    if (ids.has(row.zone)) row.zone = 'pantry'
  }
  const tomb = data.tombstones || (data.tombstones = [])
  for (const id of ids) {
    if (!tomb.some((x) => x.id === id && x.coll === 'zones')) {
      tomb.push({ id, coll: 'zones', at: now })
    }
  }
  return removed
}

const SETTINGS_KEY = 'app'

export const DEFAULT_SETTINGS = {
  units: 'metric', // 'metric' | 'imperial'
  view: 'tiles', // 'tiles' | 'list' — Stock page display mode
  seeded: false,
  ai: {
    lm: { baseUrl: 'http://127.0.0.1:8000/v1', key: '', chatModel: '', visionModel: '' },
    gemini: { apiKey: '', model: 'gemini-flash-lite-latest', customModel: '' },
    // per-task primary provider: 'lm' | 'gemini' — the other is the automatic fallback
    routing: { identify: 'gemini', recipes: 'gemini', receipt: 'gemini' },
  },
  sync: { gistId: '', token: '', lastSyncAt: 0, autoSync: true },
  assistant: { dietary: '', maxTime: 0 },
}

function deepMerge(base, patch) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) {
    return patch === undefined ? base : patch
  }
  const out = { ...base }
  for (const [k, v] of Object.entries(patch || {})) {
    out[k] = k in base ? deepMerge(base[k], v) : v
  }
  return out
}

export async function getSettings() {
  const row = await db.settings.get(SETTINGS_KEY)
  const saved = row?.value || {}
  const s = deepMerge(DEFAULT_SETTINGS, saved)
  // One-time migration (2026-12-18): the bundled default used to be
  // gemini-2.5-flash. Move devices still sitting on that exact old default to
  // the current recommended free-tier model. Gated by a flag written into the
  // row so an explicit later choice of 2.5-flash is never overridden.
  const g = saved.ai?.gemini
  if (g && g.model === 'gemini-2.5-flash' && !g.customModel && !g.modelMigration) {
    s.ai.gemini.model = 'gemini-flash-lite-latest'
    s.ai.gemini.modelMigration = true
    await db.settings.put({ key: SETTINGS_KEY, value: s })
  }
  // Migration: update LM Studio default to Brilliance/Radiance server
  const lm = saved.ai?.lm
  if (lm && lm.baseUrl === 'http://localhost:1234/v1' && !lm.baseUrlMigration) {
    s.ai.lm.baseUrl = 'http://127.0.0.1:8000/v1'
    s.ai.lm.baseUrlMigration = true
    await db.settings.put({ key: SETTINGS_KEY, value: s })
  }
  return s
}

export async function setSettings(patch) {
  const current = await getSettings()
  const next = deepMerge(current, patch)
  await db.settings.put({ key: SETTINGS_KEY, value: next })
  return next
}

// crypto.randomUUID is collision-free and available in every secure context
// (GitHub Pages is HTTPS). LAN/http origins and very old browsers fall back
// to the timestamp+random scheme.
export const uid = () =>
  globalThis.crypto?.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

/** Prune tombstones older than 30 days (used by Gist merge). */
export async function pruneTombstones() {
  const cutoff = Date.now() - 30 * 86400000
  await db.tombstones.where('at').below(cutoff).delete()
}
