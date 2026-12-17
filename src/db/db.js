import Dexie from 'dexie'

export const db = new Dexie('PantryDB')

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

export const DEFAULT_ZONES = [
  { id: 'fridge', name: 'Fridge', order: 0, kind: 'fridge' },
  { id: 'freezer', name: 'Freezer', order: 1, kind: 'freezer' },
  { id: 'pantry', name: 'Pantry', order: 2, kind: 'pantry' },
  { id: 'rack', name: 'Spice & Sauce Rack', order: 3, kind: 'rack' },
  { id: 'counter', name: 'Counter / Fruit Bowl', order: 4, kind: 'counter' },
]

const SETTINGS_KEY = 'app'

export const DEFAULT_SETTINGS = {
  units: 'metric', // 'metric' | 'imperial'
  view: 'grid', // 'grid' | 'list' | 'board'
  seeded: false,
  ai: {
    lm: { baseUrl: 'http://localhost:1234/v1', key: '', chatModel: '', visionModel: '' },
    gemini: { apiKey: '', model: 'gemini-2.5-flash', customModel: '' },
    // per-task primary provider: 'lm' | 'gemini' — the other is the automatic fallback
    routing: { identify: 'gemini', recipes: 'gemini', receipt: 'gemini' },
  },
  sync: { gistId: '', token: '', lastSyncAt: 0 },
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
  return deepMerge(DEFAULT_SETTINGS, row?.value || {})
}

export async function setSettings(patch) {
  const current = await getSettings()
  const next = deepMerge(current, patch)
  await db.settings.put({ key: SETTINGS_KEY, value: next })
  return next
}

export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

/** Prune tombstones older than 30 days (used by Gist merge). */
export async function pruneTombstones() {
  const cutoff = Date.now() - 30 * 86400000
  await db.tombstones.where('at').below(cutoff).delete()
}
