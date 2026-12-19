import React, { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Check, ShoppingCart, Trash2, Sparkles, PackageCheck, Receipt, PackagePlus, Camera, Eraser } from 'lucide-react'
import { db, uid, getSettings } from '../db/db.js'
import { FoodIcon } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { restockPurchased, ensureShoppingEntry, addReceiptLinesToStock, addReceiptLinesToShopping } from '../services/inventory.js'
import { fmtQty } from '../utils/units.js'
import { useToast } from '../components/Toast.jsx'
import { useUnitsMode } from '../hooks/useUnits.js'
import ReceiptFlow from '../components/ReceiptFlow.jsx'

export default function ShoppingList() {
  const toast = useToast()
  const shopping = useLiveQuery(() => db.shopping.orderBy('createdAt').toArray(), []) || []
  const catalog = useLiveQuery(() => db.catalog.toArray(), []) || []
  const items = useLiveQuery(() => db.items.toArray(), []) || []
  const zones = useLiveQuery(() => db.zones.orderBy('order').toArray(), []) || []
  const settings = useLiveQuery(() => getSettings(), [])
  const receipts = useLiveQuery(() => db.receipts.orderBy('createdAt').reverse().limit(5).toArray(), []) || []
  const unitsMode = useUnitsMode()
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [unit, setUnit] = useState('pcs')
  const [showReceipt, setShowReceipt] = useState(false)

  const unchecked = shopping.filter((s) => !s.checked)
  const checked = shopping.filter((s) => s.checked)

  // Auto-suggested: out-of-stock / low items not already listed
  const suggested = items
    .filter((i) => {
      if (i.qty > 0) {
        const low = Number(i.lowStock) > 0 ? Number(i.lowStock) : 1
        return i.qty < low
      }
      return true
    })
    // String(...) guards: a legacy shopping row with a missing/non-string name
    // must never crash the page render (it used to throw during render).
    .filter((i) => !shopping.some((s) => !s.checked && (s.catalogId ? s.catalogId === i.catalogId : String(s.name || '').toLowerCase() === String(i.name || '').toLowerCase())))
    .slice(0, 8)

  // The only categories are the storage zones — group the list by zone.
  const groups = {}
  for (const s of [...checked, ...unchecked]) {
    const z = zones.find((zn) => zn.id === s.zoneId)
    const key = z?.name || zones[0]?.name || 'Pantry'
    ;(groups[key] ||= []).push(s)
  }
  const groupNames = [
    ...zones.map((z) => z.name).filter((n) => groups[n]),
    ...Object.keys(groups).filter((n) => !zones.some((z) => z.name === n)),
  ]

  const add = async () => {
    if (!name.trim()) return
    try {
      const entry = await ensureShoppingEntry({
        name: name.trim(),
        qty: Number(qty) > 0 ? Number(qty) : 1,
        unit,
        iconId: matchIcon(name) || 'box',
        auto: false,
      })
      toast(`${entry.name} added to list`)
      setName('')
      setQty(1)
    } catch (e) {
      // Never fail silently — an add that didn't happen must be visible.
      toast(`Could not add “${name.trim()}”: ${e?.message || e}`)
    }
  }

  const toggle = async (s) => {
    await db.shopping.update(s.id, { checked: !s.checked, updatedAt: Date.now() })
  }

  const remove = async (s) => {
    const snap = { ...s }
    await db.tombstones.put({ id: s.id, coll: 'shopping', at: Date.now() })
    await db.shopping.delete(s.id)
    toast(`${snap.name} removed`, {
      action: {
        label: 'Undo',
        fn: async () => {
          await db.tombstones.delete(s.id)
          await db.shopping.put(snap)
        },
      },
    })
  }

  const restock = async () => {
    const { restored } = await restockPurchased()
    if (restored) toast(`${restored} purchased item${restored > 1 ? 's' : ''} back in stock`)
  }

  const addSuggested = async (i) => {
    try {
      const entry = await ensureShoppingEntry({
        catalogId: i.catalogId,
        name: i.name,
        qty: 1,
        unit: i.unit,
        iconId: i.iconId,
        zoneId: i.zoneId,
        auto: true,
      })
      toast(`${entry.name} added`)
    } catch (e) {
      toast(`Could not add “${i.name}”: ${e?.message || e}`)
    }
  }

  const readdReceipt = async (r, mode) => {
    try {
      if (mode === 'stock') {
        const n = await addReceiptLinesToStock(r.lines, zones[0]?.id || 'pantry')
        toast(`${n} item${n > 1 ? 's' : ''} from “${r.store}” added to stock`)
      } else {
        const n = await addReceiptLinesToShopping(r.lines)
        toast(`${n} item${n > 1 ? 's' : ''} from “${r.store}” added to list`)
      }
    } catch (e) {
      toast(`Could not re-add: ${e.message}`)
    }
  }

  const deleteReceipt = async (r) => {
    const snap = { ...r }
    await db.tombstones.put({ id: r.id, coll: 'receipts', at: Date.now() })
    await db.receipts.delete(r.id)
    toast(`Receipt “${r.store}” deleted`, {
      action: {
        label: 'Undo',
        fn: async () => {
          await db.tombstones.delete(r.id)
          await db.receipts.put(snap)
        },
      },
    })
  }

  /** Remove all checked rows in one go — undoable like every other delete. */
  const clearPurchased = async () => {
    if (!checked.length) return
    const snap = checked.map((s) => ({ ...s }))
    const at = Date.now()
    await db.transaction('rw', [db.shopping, db.tombstones], async () => {
      await db.tombstones.bulkPut(snap.map((s) => ({ id: s.id, coll: 'shopping', at })))
      await db.shopping.bulkDelete(snap.map((s) => s.id))
    })
    toast(`Cleared ${snap.length} purchased item${snap.length > 1 ? 's' : ''}`, {
      action: {
        label: 'Undo',
        fn: async () => {
          await db.shopping.bulkPut(snap)
          await db.tombstones.bulkDelete(snap.map((s) => s.id))
        },
      },
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Shopping list</h1>
          <p className="text-sm text-ink/50">
            {unchecked.length} to buy{checked.length ? ` · ${checked.length} purchased` : ''}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          <button className="btn-soft" onClick={() => setShowReceipt(true)}>
            <Receipt size={16} /> Scan receipt
          </button>
          <button className="btn-primary" disabled={!checked.length} onClick={restock}>
            <PackageCheck size={16} /> Restock purchased
          </button>
          <button className="btn-soft" disabled={!checked.length} onClick={clearPurchased}>
            <Eraser size={16} /> Clear purchased
          </button>
        </div>
      </div>

      {/* Manual add */}
      <div className="card p-3 flex gap-2 items-center">
        <input
          className="field flex-1"
          placeholder="Add to list… e.g. milk"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <input type="number" min="0" step="any" className="field w-16 text-center" value={qty} onChange={(e) => setQty(e.target.value)} />
        <select className="field w-24" value={unit} onChange={(e) => setUnit(e.target.value)}>
          {['pcs', 'pack', 'bottle', 'jar', 'can', 'bag', 'g', 'kg', 'mL', 'L'].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <button className="btn-soft px-3" onClick={add} aria-label="Add">
          <Plus size={16} />
        </button>
      </div>

      {/* Suggested */}
      {suggested.length > 0 && (
        <section>
          <h2 className="text-xs font-bold text-ink/50 mb-2 flex items-center gap-1.5">
            <Sparkles size={13} className="text-terra-500" /> SUGGESTED — low or out at home
          </h2>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
            {suggested.map((i) => (
              <button key={i.id} onClick={() => addSuggested(i)} className="shrink-0 card px-3 py-2 flex items-center gap-2 hover:scale-[1.03] transition">
                <FoodIcon iconId={i.iconId} tint={i.tint} size={26} />
                <span className="text-xs font-bold max-w-[9rem] truncate">{i.name}</span>
                <span className="w-5 h-5 rounded-full bg-terra-500 text-white flex items-center justify-center">
                  <Plus size={12} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Zone groups */}
      {groupNames.length === 0 && !suggested.length && (
        <div className="card p-10 text-center">
          <ShoppingCart size={34} className="mx-auto text-ink/20 mb-2" />
          <p className="font-bold mb-1">List is empty</p>
          <p className="text-sm text-ink/50">Add items above — or restock what you just bought.</p>
        </div>
      )}
      {groupNames.map((g) => (
        <section key={g} className="card p-3">
          <h2 className="text-sm font-bold mb-2 flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-terra-100 text-terra-600 flex items-center justify-center">
              <ShoppingCart size={13} />
            </span>
            {g}
            <span className="ml-auto text-[11px] text-ink/45 font-bold">
              {groups[g].filter((s) => !s.checked).length}/{groups[g].length}
            </span>
          </h2>
          <div className="space-y-1">
            {groups[g].map((s) => (
              <div key={s.id} className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition ${s.checked ? 'bg-creamdark/40 opacity-60' : 'bg-white'}`}>
                <button
                  onClick={() => toggle(s)}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition active:scale-90 ${
                    s.checked ? 'bg-green-500 border-green-500 text-white' : 'border-creamdark'
                  }`}
                  aria-label={s.checked ? 'Mark as not purchased' : 'Mark as purchased'}
                >
                  {s.checked && <Check size={14} />}
                </button>
                <FoodIcon iconId={s.iconId} tint={s.tint} size={28} />
                <span className={`text-sm font-semibold flex-1 truncate ${s.checked ? 'line-through' : ''}`}>
                  {s.name}
                  {s.auto && <span className="ml-1.5 text-[9px] font-bold text-terra-500 bg-terra-50 rounded-full px-1.5 py-0.5 align-middle">auto</span>}
                </span>
                <span className="text-xs text-ink/45 font-bold tabular-nums">
                  {s.qty > 0 ? fmtQty(s.qty, s.unit, unitsMode) : ''}
                </span>
                <button onClick={() => remove(s)} className="text-ink/25 hover:text-red-500" aria-label="Remove">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Recent receipts */}
      {receipts.length > 0 && (
        <section>
          <h2 className="text-xs font-bold text-ink/50 mb-2 flex items-center gap-1.5">
            <Receipt size={13} className="text-terra-500" /> RECENT RECEIPTS
          </h2>
          <div className="space-y-1.5">
            {receipts.map((r) => (
              <div key={r.id} className="card px-3 py-2.5 flex items-center gap-3">
                {r.image ? (
                  <img src={r.image} alt="" className="w-10 h-10 rounded-lg object-cover ring-1 ring-creamdark shrink-0" />
                ) : (
                  <span className="w-10 h-10 rounded-lg bg-creamdark flex items-center justify-center text-ink/40 shrink-0">
                    <Receipt size={16} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold truncate">{r.store}</p>
                  <p className="text-[11px] text-ink/45">
                    {(r.lines || []).length} items
                    {r.date && <span className="ml-1.5">{r.date}</span>}
                    {r.total > 0 && <span className="ml-1.5 font-bold text-ink/60">· ${r.total}</span>}
                  </p>
                </div>
                <button className="btn-soft px-2.5 py-1.5 text-[11px] shrink-0" onClick={() => readdReceipt(r, 'stock')} title="Add all lines back to stock">
                  <PackagePlus size={13} /> Stock
                </button>
                <button className="btn-soft px-2.5 py-1.5 text-[11px] shrink-0" onClick={() => readdReceipt(r, 'shopping')} title="Add all lines to the shopping list">
                  <Plus size={13} /> List
                </button>
                <button className="text-ink/25 hover:text-red-500 shrink-0" onClick={() => deleteReceipt(r)} aria-label="Delete receipt">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {showReceipt && (
        <ReceiptFlow
          zones={zones}
          settings={settings}
          onDone={() => setShowReceipt(false)}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  )
}
