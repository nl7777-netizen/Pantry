import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, Camera, LayoutGrid, List, Zap, Clock, Receipt, ArrowUpDown } from 'lucide-react'
import { db } from '../db/db.js'
import { getSettings, setSettings } from '../db/db.js'
import { todayStr, freshness } from '../utils/freshness.js'
import { FoodIcon } from '../data/icons.jsx'
import { ItemCard, ItemRow } from '../components/Items.jsx'
import ItemForm from '../components/ItemForm.jsx'
import SnapFlow from '../components/SnapFlow.jsx'
import ReceiptFlow from '../components/ReceiptFlow.jsx'
import { useToast } from '../components/Toast.jsx'
import { upsertStockRow } from '../services/inventory.js'

/** Stock display modes — tiles (icon grid) or a compact list. */
const VIEWS = [
  { id: 'tiles', icon: LayoutGrid, label: 'Tiles' },
  { id: 'list', icon: List, label: 'List' },
]

export default function Inventory() {
  const items = useLiveQuery(() => db.items.toArray(), []) || []
  const zones = useLiveQuery(() => db.zones.orderBy('order').toArray(), []) || []
  const settings = useLiveQuery(() => getSettings(), [])
  const [zoneId, setZoneId] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('recent')
  const [q, setQ] = useState('')
  // View preference lives in settings; an in-session override keeps the toggle
  // instant even before the settings query resolves.
  const [viewOverride, setViewOverride] = useState(null)
  const [editItem, setEditItem] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showSnap, setShowSnap] = useState(false)
  const [showBatch, setShowBatch] = useState(false)
  const [showReceipt, setShowReceipt] = useState(false)

  // Legacy 'grid'/'board' values (removed in ebf3097) fall back to tiles.
  const view = viewOverride || (settings?.view === 'list' ? 'list' : 'tiles')
  const changeView = async (v) => {
    setViewOverride(v)
    try {
      await setSettings({ view: v })
    } catch {
      /* preference is best-effort */
    }
  }

  const zoneMap = useMemo(() => Object.fromEntries(zones.map((z) => [z.id, z])), [zones])

  const expiring = useMemo(
    () => items.filter((i) => i.qty > 0 && ['soon', 'expired'].includes(freshness(i).state)),
    [items]
  )

  const matchesStatus = (i) => {
    const low = Number(i.lowStock) > 0 ? Number(i.lowStock) : 1
    switch (status) {
      case 'low': return i.qty > 0 && i.qty < low
      case 'out': return i.qty === 0
      case 'soon': return i.qty > 0 && ['soon', 'expired'].includes(freshness(i).state)
      default: return true
    }
  }

  const filtered = items
    .filter((i) => {
      if (zoneId !== 'all' && i.zoneId !== zoneId) return false
      if (!matchesStatus(i)) return false
      const t = q.trim().toLowerCase()
      if (t && !(i.name || '').toLowerCase().includes(t)) return false
      return true
    })
    .sort((a, b) => {
      if (sort === 'name') return (a.name || '').localeCompare(b.name || '')
      if (sort === 'expiry') {
        if (!a.expiryDate && !b.expiryDate) return (b.updatedAt || 0) - (a.updatedAt || 0)
        if (!a.expiryDate) return 1
        if (!b.expiryDate) return -1
        return a.expiryDate.localeCompare(b.expiryDate)
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0)
    })

  const onSaved = () => {}

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">Stock</h1>
        <div className="flex items-center gap-1.5">
          <button className="btn-soft px-3 py-2 text-xs" onClick={() => setShowBatch(true)} title="Batch restock from frequently bought">
            <Zap size={15} className="text-terra-500" /> Batch
          </button>
          <button className="btn-soft px-3 py-2 text-xs" onClick={() => setShowSnap(true)} title="Snap & Identify">
            <Camera size={15} className="text-terra-500" />
          </button>
          <button className="btn-soft px-3 py-2 text-xs" onClick={() => setShowReceipt(true)} title="Scan a receipt">
            <Receipt size={15} className="text-terra-500" />
          </button>
          <button className="btn-primary px-3.5 py-2" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Add
          </button>
        </div>
      </div>

      {/* Expiring soon — one tap to filter */}
      {expiring.length > 0 && (
        <button
          onClick={() => setStatus('soon')}
          className="w-full card p-3 flex items-center gap-2.5 text-left border border-amber-200 bg-amber-50"
        >
          <Clock size={16} className="text-amber-600 shrink-0" />
          <span className="text-sm font-semibold text-amber-800 flex-1">
            {expiring.length} item{expiring.length > 1 ? 's' : ''} expiring soon or expired
          </span>
          <span className="text-xs font-bold text-amber-700">View →</span>
        </button>
      )}

      {/* Search + sort + view toggle — one compact row */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[10rem]">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35" />
          <input className="field pl-10" placeholder="Search stock…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="flex items-center gap-1 text-xs font-bold text-ink/45 shrink-0">
          <ArrowUpDown size={13} />
          <span className="sr-only">Sort</span>
          <select className="field w-auto py-1.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Recent</option>
            <option value="name">A–Z</option>
            <option value="expiry">Expiry</option>
          </select>
        </label>
        <div className="flex items-center gap-0.5 bg-white rounded-xl p-1 shadow-sm shrink-0">
          {VIEWS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => changeView(id)}
              aria-pressed={view === id}
              title={`${label} view`}
              aria-label={`${label} view`}
              className={`btn px-2 py-1.5 ${view === id ? 'bg-terra-500 text-white' : 'text-ink/45'}`}
            >
              <Icon size={14} />
            </button>
          ))}
        </div>
      </div>

      {/* Zone + status chips — one scrollable row (status chips toggle off) */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 items-center">
        <button className={zoneId === 'all' ? 'chip-on' : 'chip-off'} onClick={() => setZoneId('all')}>
          All ({items.length})
        </button>
        {zones.map((z) => (
          <button key={z.id} className={zoneId === z.id ? 'chip-on' : 'chip-off'} onClick={() => setZoneId(z.id)}>
            {z.name} ({items.filter((i) => i.zoneId === z.id).length})
          </button>
        ))}
        <span className="w-px h-4 bg-creamdark shrink-0" aria-hidden="true" />
        {[
          { id: 'soon', label: 'Expiring' },
          { id: 'low', label: 'Low' },
          { id: 'out', label: 'Out' },
        ].map((s) => (
          <button
            key={s.id}
            className={status === s.id ? 'chip-on' : 'chip-off'}
            onClick={() => setStatus(status === s.id ? 'all' : s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {view === 'tiles' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {filtered.map((i) => (
            <ItemCard key={i.id} item={i} zones={zoneMap} onEdit={setEditItem} onDelete={onSaved} />
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((i) => (
            <ItemRow key={i.id} item={i} zones={zoneMap} onEdit={setEditItem} onDelete={onSaved} />
          ))}
        </div>
      )}
      {!filtered.length && (
        <div className="card p-10 text-center">
          <p className="font-bold mb-1">Nothing here yet</p>
          <p className="text-sm text-ink/50 mb-4">Add your first item or snap a photo to identify one.</p>
          <button className="btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Add item
          </button>
        </div>
      )}

      {/* Modals */}
      {showAdd && <ItemForm zones={zones} settings={settings} onSaved={() => setShowAdd(false)} onClose={() => setShowAdd(false)} />}
      {showSnap && <SnapFlow zones={zones} settings={settings} onAdded={() => setShowSnap(false)} onClose={() => setShowSnap(false)} />}
      {showReceipt && <ReceiptFlow zones={zones} settings={settings} onDone={() => setShowReceipt(false)} onClose={() => setShowReceipt(false)} />}
      {editItem && <ItemForm item={editItem} zones={zones} settings={settings} onSaved={() => setEditItem(null)} onClose={() => setEditItem(null)} />}
      {showBatch && <BatchMode zones={zones} onDone={() => setShowBatch(false)} onClose={() => setShowBatch(false)} />}
    </div>
  )
}

/** Batch entry / quick restock: tap frequently-bought catalog items to restock them. */
function BatchMode({ zones, onDone, onClose }) {
  const toast = useToast()
  // Snapshot the catalog ONCE when the modal opens. A live query ordered by
  // `lastUsed` reshuffles the grid after every tap (restock bumps lastUsed),
  // so tiles slid out from under the finger mid-session and taps landed on the
  // wrong product. The DB still records lastUsed for future sessions.
  const [catalog, setCatalog] = useState([])
  useEffect(() => {
    let live = true
    db.catalog
      .orderBy('lastUsed')
      .reverse()
      .limit(40)
      .toArray()
      .then((rows) => {
        if (live) setCatalog(rows)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const [added, setAdded] = useState({})
  // Synchronous mirror of `added`: reading state inside restock() races with
  // the awaits below, so two rapid taps on the same item both saw 0 and the
  // badge/total undercounted. The ref is updated right after each write.
  const addedRef = useRef({})
  // Writes are chained so rapid taps on the same item cannot interleave the
  // read-then-write inside upsertStockRow() and silently drop a tap.
  const writeChain = useRef(Promise.resolve())
  const zoneMap = Object.fromEntries(zones.map((z) => [z.id, z]))

  const writeRestock = async (c) => {
    const row = await upsertStockRow({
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
    toast(
      row.merged
        ? `${c.name} → now ${row.qty} ${row.unit}`
        : `${c.name} → ${zoneMap[c.zone]?.name || 'Pantry'}`
    )
  }

  const restock = (c) => {
    const n = (addedRef.current[c.id] || 0) + 1
    addedRef.current = { ...addedRef.current, [c.id]: n }
    setAdded(addedRef.current)
    writeChain.current = writeChain.current
      .then(() => writeRestock(c))
      .catch((e) => toast(`Could not restock ${c.name}: ${e.message}`))
  }

  const total = Object.values(added).reduce((a, b) => a + b, 0)
  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full md:max-w-lg max-h-[90dvh] flex flex-col bg-cream rounded-t-3xl md:rounded-3xl shadow-pop animate-popin">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="text-lg font-bold">Batch restock</h2>
            <p className="text-xs text-ink/50">Tap frequently bought items to add them back in.</p>
          </div>
          <button
            className="btn-primary px-4 py-2 text-sm"
            disabled={!total}
            onClick={() => {
              toast(`${total} item${total > 1 ? 's' : ''} restocked`)
              onDone()
            }}
          >
            Done{total ? ` (${total})` : ''}
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-5">
          <div className="grid grid-cols-2 gap-2">
            {catalog.map((c) => (
              <button
                key={c.id}
                onClick={() => restock(c)}
                className="card p-2.5 flex items-center gap-2 text-left hover:scale-[1.02] transition relative"
              >
                <FoodIcon iconId={c.iconId} tint={c.tint} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold truncate">{c.name}</span>
                  <span className="block text-[10px] text-ink/45 truncate">
                    {[zoneMap[c.zone]?.name, c.store].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
                {added[c.id] > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[1.3rem] h-5 px-1 rounded-full bg-terra-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {added[c.id]}
                  </span>
                )}
              </button>
            ))}
          </div>
          {!catalog.length && <p className="text-sm text-ink/40 text-center py-8">No catalog items yet — add products first.</p>}
        </div>
      </div>
    </div>
  )
}
