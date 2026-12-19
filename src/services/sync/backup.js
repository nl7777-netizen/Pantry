// Manual JSON backup / restore (instant, 100% local, no account needed).
import { db, pruneTombstones, getSettings, setSettings, sanitizeZoneState } from '../../db/db.js'
import { repairShoppingNames } from '../../db/shoppingRepair.js'
import { serializeThumbRows, reviveThumbRows } from '../image.js'

/**
 * Return settings without any credential fields, so backup files never carry
 * them (files get shared, uploaded, and left in cloud drives). `sync.gistId`
 * is kept — an identifier, not a secret.
 */
function stripSecrets(settings) {
  if (!settings || typeof settings !== 'object') return {}
  const { sync = {}, ai = {}, ...rest } = settings
  const { token: _token, ...syncRest } = sync || {}
  const { gemini = {}, lm = {}, ...aiRest } = ai || {}
  const { apiKey: _apiKey, ...geminiRest } = gemini || {}
  const { key: _key, ...lmRest } = lm || {}
  return { ...rest, ai: { ...aiRest, gemini: geminiRest, lm: lmRest }, sync: syncRest }
}

export async function buildExport() {
  const [zones, shelves, catalog, items, shopping, receipts, tombstones] = await Promise.all([
    db.zones.toArray(),
    db.shelves.toArray(),
    db.catalog.toArray(),
    db.items.toArray(),
    db.shopping.toArray(),
    db.receipts.toArray(),
    db.tombstones.toArray(),
  ])
  // Credentials are stripped here so exports never contain them; importBackup
  // also refuses to adopt them, so old files carrying keys stay harmless.
  const settings = stripSecrets(await getSettings())
  return {
    v: 1,
    app: 'pantry',
    at: Date.now(),
    // Thumbs are Blobs in IndexedDB but JSON.stringify flattens them to `{}`:
    // serialise them to data URLs so a restored backup keeps its photos.
    data: {
      zones,
      shelves,
      catalog: await serializeThumbRows(catalog),
      items: await serializeThumbRows(items),
      shopping,
      receipts,
      tombstones,
    },
    settings,
  }
}

export async function downloadBackup() {
  const state = await buildExport()
  const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pantry-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function validate(state) {
  if (!state || typeof state !== 'object') throw new Error('Not a valid backup file')
  if (state.app !== 'pantry') throw new Error('This file is not a Pantry backup')
  const d = state.data
  if (!d || !Array.isArray(d.items) || !Array.isArray(d.catalog)) throw new Error('Backup file is missing inventory data')
  return state
}

/**
 * Import a backup. merge=true keeps existing records (newer wins),
 * merge=false replaces everything.
 */
export async function importBackup(file, { merge = true } = {}) {
  const text = await file.text()
  const state = validate(JSON.parse(text))
  const d = state.data
  // Old backups can contain zones the app no longer has (custom/Rack/Counter
  // rows): force the three-zone invariant before anything is written.
  sanitizeZoneState(d)
  // Same invariant as Gist sync: no nameless shopping rows enter the DB.
  repairShoppingNames(d.shopping, d.catalog || [])
  // Thumbs arrive as data URLs (or `{}` poison from pre-fix exports):
  // rehydrate to Blobs for IndexedDB; anything malformed becomes null and the
  // UI falls back to the item icon.
  d.items = reviveThumbRows(d.items)
  d.catalog = reviveThumbRows(d.catalog)

  await db.transaction('rw', [db.zones, db.shelves, db.catalog, db.items, db.shopping, db.receipts, db.tombstones], async () => {
    if (!merge) {
      await db.zones.clear()
      await db.shelves.clear()
      await db.catalog.clear()
      await db.items.clear()
      await db.shopping.clear()
      await db.receipts.clear()
      await db.tombstones.clear()
    } else {
      const keep = async (coll, rows) => {
        const existing = await db[coll].toArray()
        const byId = new Map(existing.map((r) => [r.id, r]))
        for (const r of rows) {
          const e = byId.get(r.id)
          if (e && (e.updatedAt || e.createdAt || 0) > (r.updatedAt || r.createdAt || 0)) continue
          byId.set(r.id, r)
        }
        await db[coll].bulkPut([...byId.values()])
      }
      await keep('zones', d.zones || [])
      await keep('shelves', d.shelves || [])
      await keep('catalog', d.catalog || [])
      await keep('items', d.items || [])
      await keep('shopping', d.shopping || [])
      await keep('receipts', d.receipts || [])
      await keep('tombstones', d.tombstones || [])
    }
    await pruneTombstones()
  })

  if (state.settings) {
    // Never adopt credentials from a backup file: an old export would silently
    // re-point this device at a stale gist/token (or disable sync outright),
    // and a borrowed file shouldn't carry someone else's Gemini/LM Studio key.
    // setSettings() deep-merges, so omitting these keeps the device's own.
    const { sync: _ignoredSync, ai: aiIn = {}, ...rest } = state.settings
    const { gemini: geminiIn = {}, lm: lmIn = {}, ...aiRest } = aiIn || {}
    const { apiKey: _ignoredGeminiKey, ...geminiRest } = geminiIn || {}
    const { key: _ignoredLmKey, ...lmRest } = lmIn || {}
    await setSettings({ ...rest, ai: { ...aiRest, gemini: geminiRest, lm: lmRest } })
  }
  return state
}
