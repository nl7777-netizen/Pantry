import React, { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Search, Plus, Merge, Trash2, PackagePlus } from 'lucide-react'
import { db, uid } from '../db/db.js'
import { FoodIcon } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { todayStr } from '../utils/freshness.js'
import { UNITS } from '../utils/units.js'
import { safeUrl } from '../utils/safeUrl.js'
import IconPicker from '../components/IconPicker.jsx'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toast.jsx'

const norm = (s) => String(s || '').toLowerCase().trim()

export default function CatalogPage() {
  const toast = useToast()
  const catalog = useLiveQuery(() => db.catalog.orderBy('lastUsed').reverse().toArray(), []) || []
  const zones = useLiveQuery(() => db.zones.orderBy('order').toArray(), []) || []
  const [q, setQ] = useState('')
  // The only categories are the storage zones (fridge / freezer / pantry).
  const [zoneF, setZoneF] = useState('')
  const [pickIconFor, setPickIconFor] = useState(null)
  const [editFor, setEditFor] = useState(null)
  const [restockFor, setRestockFor] = useState(null)
  const [mergeFor, setMergeFor] = useState(null)

  const filtered = catalog.filter((c) => {
    if (zoneF && c.zone !== zoneF) return false
    const t = norm(q)
    if (!t) return true
    return (
      norm(c.name).includes(t) ||
      norm(c.brand).includes(t) ||
      (c.barcode && c.barcode.includes(t))
    )
  })

  const restock = async (c) => {
    await db.items.add({
      id: uid(),
      catalogId: c.id,
      name: c.name,
      iconId: c.iconId,
      tint: c.tint,
      thumb: c.thumb,
      qty: 1,
      unit: c.unit,
      zoneId: c.zone || 'pantry',
      shelfId: null,
      purchaseDate: todayStr(0),
      expiryDate: todayStr(c.shelfLifeUnopenedDays || 30),
      opened: false,
      lowStock: 1,
      notes: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
    await db.catalog.update(c.id, { lastUsed: Date.now() })
    toast(`${c.name} restocked → ${zones.find((z) => z.id === c.zone)?.name || 'Pantry'}`)
    setRestockFor(null)
  }

  const merge = async (targetId) => {
    const target = catalog.find((c) => c.id === targetId)
    if (!target) return
    const tName = norm(target.name)
    const dups = catalog.filter((c) => c.id !== target.id && (norm(c.name) === tName || (c.barcode && c.barcode === target.barcode)))
    if (!dups.length) return toast('No duplicates found to merge')
    await db.transaction('rw', [db.catalog, db.items, db.shopping, db.tombstones], async () => {
      for (const d of dups) {
        await db.items.where('catalogId').equals(d.id).modify({ catalogId: target.id })
        await db.shopping.where('catalogId').equals(d.id).modify({ catalogId: target.id })
        await db.catalog.delete(d.id)
        // Tombstone the folded duplicate: without it a Gist sync would merge
        // the row straight back from the other device's copy.
        await db.tombstones.put({ id: d.id, coll: 'catalog', at: Date.now() })
      }
      await db.catalog.update(target.id, { updatedAt: Date.now() })
    })
    toast(`Merged ${dups.length} duplicate${dups.length > 1 ? 's' : ''} into “${target.name}”`)
  }

  const removeCatalog = async (c) => {
    // Snapshot the row first so the Undo action can restore it byte-for-byte.
    const row = await db.catalog.get(c.id)
    if (!row) return
    const linked = await db.items.where('catalogId').equals(c.id).count()
    await db.catalog.delete(c.id)
    await db.tombstones.put({ id: c.id, coll: 'catalog', at: Date.now() })
    toast(
      linked
        ? `Catalog entry deleted — ${linked} item${linked === 1 ? '' : 's'} keep${linked === 1 ? 's' : ''} their name & icon`
        : 'Catalog entry deleted',
      {
        action: {
          label: 'Undo',
          fn: async () => {
            await db.tombstones.delete(c.id)
            await db.catalog.put(row)
            toast(`“${row.name}” restored`)
          },
        },
      }
    )
  }

  // Duplicates the pending merge would fold in (shown in the confirm Modal).
  // Must mirror merge()'s dedupe condition exactly.
  const mergeDups = mergeFor
    ? catalog.filter((c) => c.id !== mergeFor.id && (norm(c.name) === norm(mergeFor.name) || (c.barcode && c.barcode === mergeFor.barcode)))
    : []

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Product catalog</h1>
          <p className="text-sm text-ink/50">{catalog.length} saved products — future scans & snaps recognize these instantly.</p>
        </div>
        <button className="btn-primary px-3.5 py-2 text-sm" onClick={() => setEditFor({})}>
          <Plus size={15} /> New
        </button>
      </div>

      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
        <input className="field pl-10" placeholder="Search name, brand or barcode…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        <button className={zoneF === '' ? 'chip-on' : 'chip-off'} onClick={() => setZoneF('')}>All</button>
        {zones.map((z) => (
          <button key={z.id} className={zoneF === z.id ? 'chip-on' : 'chip-off'} onClick={() => setZoneF(z.id)}>
            {z.name}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.map((c) => {
          return (
            <div key={c.id} className="card p-3 flex items-center gap-3 animate-fadeup">
              <button onClick={() => setPickIconFor(c)} className="shrink-0" title="Change icon">
                <FoodIcon iconId={c.iconId} tint={c.tint} size={44} />
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm truncate">{c.name}</p>
                <p className="text-[11px] text-ink/45 truncate">
                  {[c.brand, c.store, c.packSize, c.barcode && `#${c.barcode}`].filter(Boolean).join(' · ') || '—'}
                </p>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span className="text-[10px] text-ink/40 font-semibold">
                    {zones.find((z) => z.id === c.zone)?.name || c.zone} · {c.shelfLifeUnopenedDays || '—'}d unopened · last used {new Date(c.lastUsed).toLocaleDateString('en-AU')}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button className="btn-soft px-2.5 py-1 text-[11px]" onClick={() => setRestockFor(c)} title="1-tap restock">
                  <PackagePlus size={12} /> Restock
                </button>
                <div className="flex gap-1">
                  <button className="btn-soft px-2 py-1" onClick={() => setEditFor(c)} title="Edit">Edit</button>
                  <button className="btn-soft px-2 py-1" onClick={() => setMergeFor(c)} title="Merge duplicates">
                    <Merge size={12} />
                  </button>
                  <button className="btn-danger px-2 py-1" onClick={() => removeCatalog(c)} title="Delete">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
        {!filtered.length && (
          <div className="card p-10 text-center">
            <p className="font-bold mb-1">No products yet</p>
            <p className="text-sm text-ink/50">Products you confirm from Snap & Identify are saved here automatically.</p>
          </div>
        )}
      </div>

      {pickIconFor && (
        <IconPicker
          initialIconId={pickIconFor.iconId}
          initialTint={pickIconFor.tint}
          onPick={({ iconId, tint }) => {
            db.catalog.update(pickIconFor.id, { iconId, tint, updatedAt: Date.now() })
            toast('Icon updated')
            setPickIconFor(null)
          }}
          onClose={() => setPickIconFor(null)}
        />
      )}
      {editFor !== null && (
        <CatalogEditor
          record={editFor || null}
          zones={zones}
          onSaved={() => {
            setEditFor(null)
            toast('Catalog saved')
          }}
          onClose={() => setEditFor(null)}
        />
      )}
      {restockFor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-6">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setRestockFor(null)} />
          <div className="relative card p-5 w-full max-w-xs text-center animate-popin">
            <FoodIcon iconId={restockFor.iconId} tint={restockFor.tint} size={56} className="mx-auto" />
            <p className="font-bold mt-2">{restockFor.name}</p>
            <p className="text-xs text-ink/50 mb-3">Add 1 × {restockFor.unit} to stock</p>
            <div className="flex gap-2">
              <button className="btn-soft flex-1" onClick={() => setRestockFor(null)}>Cancel</button>
              <button className="btn-primary flex-1" onClick={() => restock(restockFor)}>Restock</button>
            </div>
          </div>
        </div>
      )}
      {mergeFor && (
        <Modal
          title="Merge duplicates?"
          onClose={() => setMergeFor(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-soft text-xs" onClick={() => setMergeFor(null)}>Cancel</button>
              <button
                className="btn-primary text-xs"
                disabled={!mergeDups.length}
                onClick={async () => {
                  const id = mergeFor.id
                  setMergeFor(null)
                  await merge(id)
                }}
              >
                <Merge size={13} />
                {mergeDups.length ? `Merge ${mergeDups.length} duplicate${mergeDups.length === 1 ? '' : 's'}` : 'Merge duplicates'}
              </button>
            </div>
          }
        >
          <p className="text-[13px] leading-relaxed text-ink/70">
            Items keep pointing at <b>“{mergeFor.name}”</b>; other catalog entries with the same
            barcode or name get folded into it. This cannot be undone.
          </p>
          {!mergeDups.length && (
            <p className="text-[12px] text-ink/50 mt-2">No duplicates found — nothing to merge.</p>
          )}
        </Modal>
      )}
    </div>
  )
}

function CatalogEditor({ record, zones, onSaved, onClose }) {
  const toast = useToast()
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [f, setF] = useState(() => ({
    id: record?.id || '',
    barcode: record?.barcode || '',
    brand: record?.brand || '',
    store: record?.store || '',
    name: record?.name || '',
    packSize: record?.packSize || '',
    unit: record?.unit || 'pcs',
    // Legacy field — no longer shown or edited; kept so edits don't wipe old rows.
    category: record?.category || '',
    iconId: record?.iconId || 'box',
    tint: record?.tint || '',
    zone: record?.zone || 'pantry',
    shelfLifeUnopenedDays: record?.shelfLifeUnopenedDays ?? 30,
    shelfLifeOpenedDays: record?.shelfLifeOpenedDays ?? 3,
    url: record?.url || '',
  }))
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  const save = async () => {
    if (!f.name.trim()) return toast('Name is required')
    try {
      await db.catalog.put({
        ...f,
        // Never persist a non-http(s) product URL (AI responses and synced
        // rows can carry javascript: payloads into href attributes).
        url: safeUrl(f.url),
        // `id` is the primary key (not auto-increment): without this every
        // manual "New" product saved with PK '' and overwrote the previous one.
        id: f.id || uid(),
        thumb: record?.thumb || null,
        source: record?.source || 'manual',
        createdAt: record?.createdAt || Date.now(),
        updatedAt: Date.now(),
        lastUsed: record?.lastUsed || Date.now(),
      })
      onSaved()
    } catch (e) {
      toast(`Could not save: ${e.message}`)
    }
  }

  return (
    <Modal title={record?.id ? 'Edit catalog product' : 'New catalog product'} onClose={onClose} wide>
      <div className="flex items-center gap-3 mb-3">
        <button onClick={() => setShowIconPicker(true)} className="w-14 h-14 rounded-2xl bg-white shadow-card flex items-center justify-center">
          <FoodIcon iconId={f.iconId} tint={f.tint} size={48} />
        </button>
        <label className="text-xs font-bold text-ink/50 flex-1">
          Exact product name
          <input
            className="field mt-1"
            value={f.name}
            onChange={(e) => {
              const name = e.target.value
              set('name', name)
              const auto = matchIcon(name)
              if (auto) set('iconId', auto)
            }}
            placeholder="e.g. Basmati Rice 2kg Royal"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="text-xs font-bold text-ink/50">
          Brand
          <input className="field mt-1" value={f.brand} onChange={(e) => set('brand', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Store
          <input className="field mt-1" value={f.store} onChange={(e) => set('store', e.target.value)} placeholder="e.g. Woolworths, Tong Li" />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Barcode
          <input className="field mt-1" value={f.barcode} onChange={(e) => set('barcode', e.target.value)} placeholder="EAN/UPC" />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Pack size
          <input className="field mt-1" value={f.packSize} onChange={(e) => set('packSize', e.target.value)} placeholder="e.g. 500 g" />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Unit
          <select className="field mt-1" value={f.unit} onChange={(e) => set('unit', e.target.value)}>
            {UNITS.map((u) => (
              <option key={u.id} value={u.id}>{u.metric}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Default zone
          <select className="field mt-1" value={f.zone} onChange={(e) => set('zone', e.target.value)}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Shelf life unopened (d)
          <input type="number" min="0" className="field mt-1" value={f.shelfLifeUnopenedDays} onChange={(e) => set('shelfLifeUnopenedDays', Number(e.target.value))} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Shelf life opened (d)
          <input type="number" min="0" className="field mt-1" value={f.shelfLifeOpenedDays} onChange={(e) => set('shelfLifeOpenedDays', Number(e.target.value))} />
        </label>
        <label className="col-span-2 text-xs font-bold text-ink/50">
          Online reference URL
          <input className="field mt-1" value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" />
        </label>
      </div>
      <button className="btn-primary w-full mt-4" onClick={save}>Save product</button>
      {showIconPicker && (
        <IconPicker
          initialIconId={f.iconId}
          initialTint={f.tint}
          onPick={({ iconId, tint }) => {
            set('iconId', iconId)
            set('tint', tint)
            setShowIconPicker(false)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}
    </Modal>
  )
}
