import React, { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Check, ShoppingCart, Trash2, Sparkles, PackageCheck } from 'lucide-react'
import { db, uid } from '../db/db.js'
import { AISLE_BY_CATEGORY, FoodIcon } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { restockPurchased, ensureShoppingEntry } from '../services/inventory.js'
import { useToast } from '../components/Toast.jsx'

const AISLE_ORDER = [
  'Produce', 'Dairy & Eggs', 'Meat & Seafood', 'Frozen', 'Bakery',
  'Pantry Aisles', 'Snacks & Sweets', 'Beverages', 'Household', 'Other',
]

export default function ShoppingList() {
  const toast = useToast()
  const shopping = useLiveQuery(() => db.shopping.orderBy('createdAt').toArray(), []) || []
  const catalog = useLiveQuery(() => db.catalog.toArray(), []) || []
  const items = useLiveQuery(() => db.items.toArray(), []) || []
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [unit, setUnit] = useState('pcs')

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
    .filter((i) => !shopping.some((s) => !s.checked && (s.catalogId ? s.catalogId === i.catalogId : s.name.toLowerCase() === i.name.toLowerCase())))
    .slice(0, 8)

  const groups = {}
  for (const s of [...checked, ...unchecked]) {
    const aisle = AISLE_BY_CATEGORY[s.category] || 'Other'
    ;(groups[aisle] ||= []).push(s)
  }
  const aisleNames = Object.keys(groups).sort((a, b) => AISLE_ORDER.indexOf(a) - AISLE_ORDER.indexOf(b))

  const add = async () => {
    if (!name.trim()) return
    const entry = await ensureShoppingEntry({
      name: name.trim(),
      qty: Number(qty) > 0 ? Number(qty) : 1,
      unit,
      iconId: matchIcon(name) || 'box',
      category: null,
      auto: false,
    })
    toast(`${entry.name} added to list`)
    setName('')
    setQty(1)
  }

  const toggle = async (s) => {
    await db.shopping.update(s.id, { checked: !s.checked })
  }

  const remove = async (s) => {
    await db.tombstones.put({ id: s.id, coll: 'shopping', at: Date.now() })
    await db.shopping.delete(s.id)
  }

  const restock = async () => {
    const { restored } = await restockPurchased()
    if (restored) toast(`${restored} purchased item${restored > 1 ? 's' : ''} back in stock`)
  }

  const addSuggested = async (i) => {
    const entry = await ensureShoppingEntry({
      catalogId: i.catalogId,
      name: i.name,
      qty: 1,
      unit: i.unit,
      iconId: i.iconId,
      category: null,
      zoneId: i.zoneId,
      auto: true,
    })
    toast(`${entry.name} added`)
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
        <button className="btn-primary" disabled={!checked.length} onClick={restock}>
          <PackageCheck size={16} /> Restock purchased
        </button>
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

      {/* Aisle groups */}
      {aisleNames.length === 0 && !suggested.length && (
        <div className="card p-10 text-center">
          <ShoppingCart size={34} className="mx-auto text-ink/20 mb-2" />
          <p className="font-bold mb-1">List is empty</p>
          <p className="text-sm text-ink/50">Add items above — or restock what you just bought.</p>
        </div>
      )}
      {aisleNames.map((aisle) => (
        <section key={aisle} className="card p-3">
          <h2 className="text-sm font-bold mb-2 flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-terra-100 text-terra-600 flex items-center justify-center">
              <ShoppingCart size={13} />
            </span>
            {aisle}
            <span className="ml-auto text-[11px] text-ink/45 font-bold">
              {groups[aisle].filter((s) => !s.checked).length}/{groups[aisle].length}
            </span>
          </h2>
          <div className="space-y-1">
            {groups[aisle].map((s) => (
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
                  {s.qty > 0 ? `${s.qty} ${s.unit}` : ''}
                </span>
                <button onClick={() => remove(s)} className="text-ink/25 hover:text-red-500" aria-label="Remove">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
