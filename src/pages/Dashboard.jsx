import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Plus, Camera, ChefHat, ShoppingCart, Search, ArrowRight, Package, AlertTriangle, XCircle, Clock, BookOpen, Receipt,
} from 'lucide-react'
import { db } from '../db/db.js'
import { getSettings } from '../db/db.js'
import { freshness, FRESHNESS_STYLE, daysUntil } from '../utils/freshness.js'
import { fmtQty } from '../utils/units.js'
import { FoodIcon } from '../data/icons.jsx'
import { ItemCard } from '../components/Items.jsx'
import ItemForm from '../components/ItemForm.jsx'
import SnapFlow from '../components/SnapFlow.jsx'
import ReceiptFlow from '../components/ReceiptFlow.jsx'
import { useUnitsMode } from '../hooks/useUnits.js'

const AILS = [
  { id: 'all', label: 'All' },
  { id: 'stock', label: 'In Stock' },
  { id: 'low', label: 'Low' },
  { id: 'out', label: 'Out' },
]

export default function Dashboard() {
  const items = useLiveQuery(() => db.items.toArray(), []) || []
  const zones = useLiveQuery(() => db.zones.orderBy('order').toArray(), []) || []
  const shopping = useLiveQuery(() => db.shopping.filter((s) => !s.checked).toArray(), []) || []
  const settings = useLiveQuery(() => getSettings(), [])
  const [editItem, setEditItem] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showSnap, setShowSnap] = useState(false)
  const [showReceipt, setShowReceipt] = useState(false)
  const [q, setQ] = useState('')
  const [aisle, setAisle] = useState('all')
  const unitsMode = useUnitsMode()

  const live = items.filter((i) => i.qty > 0)
  const expiring = live
    .map((i) => ({ item: i, f: freshness(i) }))
    .filter((x) => x.f.state !== 'fresh')
    .sort((a, b) => (a.f.days ?? 999) - (b.f.days ?? 999))
  const outCount = items.filter((i) => i.qty === 0).length
  const lowCount = items.filter((i) => {
    if (i.qty === 0) return false
    const low = Number(i.lowStock) > 0 ? Number(i.lowStock) : 1
    return i.qty < low
  }).length

  // In-the-aisle quick check
  const aisleResults = items
    .filter((i) => {
      const t = q.trim().toLowerCase()
      if (t && !i.name.toLowerCase().includes(t)) return false
      if (aisle === 'stock') return i.qty > 0
      if (aisle === 'low') {
        const low = Number(i.lowStock) > 0 ? Number(i.lowStock) : 1
        return i.qty > 0 && i.qty < low
      }
      if (aisle === 'out') return i.qty === 0
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const zoneStat = (zid) => {
    const zi = items.filter((i) => i.zoneId === zid)
    const soon = zi.filter((i) => i.qty > 0 && freshness(i).state !== 'fresh').length
    return { total: zi.length, soon }
  }

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Kitchen overview</h1>
          <p className="text-sm text-ink/50">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>

      {/* Expiring soon strip */}
      {expiring.length > 0 && (
        <section className="card p-3.5">
          <div className="flex items-center gap-2 mb-2.5">
            <span className="w-7 h-7 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
              <Clock size={15} />
            </span>
            <h2 className="font-bold text-sm">Expiring soon</h2>
            <span className="ml-auto text-xs text-ink/45">{expiring.length} item{expiring.length > 1 ? 's' : ''}</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
            {expiring.map(({ item, f }) => {
              const st = FRESHNESS_STYLE[f.state]
              return (
                <button
                  key={item.id}
                  onClick={() => setEditItem(item)}
                  className={`shrink-0 w-32 card p-2.5 text-left ring-1 ${st.ring} hover:scale-[1.02] transition`}
                >
                  <FoodIcon iconId={item.iconId} tint={item.tint} size={34} />
                  <p className="text-xs font-bold mt-1.5 leading-tight line-clamp-2">{item.name}</p>
                  <p className={`mt-1 text-[11px] font-bold ${f.state === 'expired' ? 'text-red-600' : 'text-amber-600'}`}>
                    {f.label}
                  </p>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Stats */}
      <section className="grid grid-cols-4 gap-2.5">
        <Stat icon={<Package size={16} />} label="In stock" value={live.length} tone="bg-green-100 text-green-700" to="/inventory" />
        <Stat icon={<Clock size={16} />} label="Use soon" value={expiring.length} tone="bg-amber-100 text-amber-700" to="/inventory" />
        <Stat icon={<AlertTriangle size={16} />} label="Low" value={lowCount} tone="bg-orange-100 text-orange-700" to="/inventory" />
        <Stat icon={<XCircle size={16} />} label="Out" value={outCount} tone="bg-red-100 text-red-600" to="/shopping" />
      </section>

      {/* Quick actions */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <button className="btn-primary flex-col gap-1 py-3.5 text-xs" onClick={() => setShowAdd(true)}>
          <Plus size={18} /> Add item
        </button>
        <button className="btn-soft flex-col gap-1 py-3.5 text-xs" onClick={() => setShowSnap(true)}>
          <Camera size={18} className="text-terra-500" /> Snap
        </button>
        <button className="btn-soft flex-col gap-1 py-3.5 text-xs" onClick={() => setShowReceipt(true)}>
          <Receipt size={18} className="text-terra-500" /> Receipt
        </button>
        <Link to="/assistant" className="btn-soft flex-col gap-1 py-3.5 text-xs">
          <ChefHat size={18} className="text-terra-500" /> Cook
        </Link>
        <Link to="/shopping" className="btn-soft flex-col gap-1 py-3.5 text-xs relative col-span-2 md:col-span-1">
          <ShoppingCart size={18} className="text-terra-500" /> Shopping
          {shopping.length > 0 && (
            <span className="absolute top-1.5 right-2 min-w-[1.2rem] h-5 px-1 rounded-full bg-terra-500 text-white text-[10px] font-bold flex items-center justify-center">
              {shopping.length}
            </span>
          )}
        </Link>
      </section>

      {/* In the Aisle quick check */}
      <section className="card p-3.5">
        <div className="flex items-center gap-2 mb-2.5">
          <span className="w-7 h-7 rounded-full bg-terra-100 text-terra-600 flex items-center justify-center">
            <Search size={15} />
          </span>
          <h2 className="font-bold text-sm">In the aisle? Check before you buy</h2>
        </div>
        <input className="field mb-2" placeholder="What are you holding? e.g. milk, soy sauce…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex gap-1.5 mb-2.5 overflow-x-auto no-scrollbar">
          {AILS.map((a) => (
            <button key={a.id} className={aisle === a.id ? 'chip-on' : 'chip-off'} onClick={() => setAisle(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {aisleResults.slice(0, 30).map((i) => {
            const f = freshness(i)
            const st = FRESHNESS_STYLE[f.state]
            return (
              <div key={i.id} className="flex items-center gap-2.5 rounded-xl bg-creamdark/30 px-2.5 py-2">
                <FoodIcon iconId={i.iconId} tint={i.tint} size={28} />
                <span className="text-sm font-semibold flex-1 truncate">{i.name}</span>
                {i.qty === 0 ? (
                  <span className="text-[11px] font-bold text-red-600">Out — buy it</span>
                ) : (
                  <span className={`text-[11px] font-bold ${st.dot.replace('bg-', 'text-')}`}>
                    {fmtQty(i.qty, i.unit, unitsMode)}{f.state !== 'fresh' ? ` · ${f.label}` : ''}
                  </span>
                )}
              </div>
            )
          })}
          {!aisleResults.length && (
            <p className="text-sm text-ink/40 text-center py-4">Nothing matches — safe to buy it.</p>
          )}
        </div>
      </section>

      {/* Zone snapshot */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="font-bold">Your zones</h2>
          <div className="flex items-center gap-3">
            <Link to="/catalog" className="text-xs font-bold text-terra-600 inline-flex items-center gap-1">
              <BookOpen size={13} /> Catalog
            </Link>
            <Link to="/inventory" className="text-xs font-bold text-terra-600 inline-flex items-center gap-1">
              All stock <ArrowRight size={13} />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
          {zones.map((z) => {
            const s = zoneStat(z.id)
            return (
              <Link key={z.id} to="/inventory" className="card p-3 flex items-center gap-2.5 hover:scale-[1.01] transition">
                <span className="w-9 h-9 rounded-xl bg-creamdark flex items-center justify-center text-ink/60">
                  <Package size={17} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold truncate">{z.name}</span>
                  <span className="block text-[11px] text-ink/45">
                    {s.total} item{s.total !== 1 ? 's' : ''}
                    {s.soon > 0 && <span className="text-amber-600 font-bold"> · {s.soon} soon</span>}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Modals */}
      {showAdd && <ItemForm zones={zones} settings={settings} onSaved={() => setShowAdd(false)} onClose={() => setShowAdd(false)} />}
      {showSnap && <SnapFlow zones={zones} settings={settings} onAdded={() => setShowSnap(false)} onClose={() => setShowSnap(false)} />}
      {showReceipt && <ReceiptFlow zones={zones} settings={settings} onDone={() => setShowReceipt(false)} onClose={() => setShowReceipt(false)} />}
      {editItem && <ItemForm item={editItem} zones={zones} settings={settings} onSaved={() => setEditItem(null)} onClose={() => setEditItem(null)} />}
    </div>
  )
}

function Stat({ icon, label, value, tone, to }) {
  return (
    <Link to={to} className="card p-3 flex flex-col gap-1 hover:scale-[1.02] transition">
      <span className={`w-7 h-7 rounded-full flex items-center justify-center ${tone}`}>{icon}</span>
      <span className="text-xl font-extrabold leading-none">{value}</span>
      <span className="text-[11px] text-ink/50 font-semibold">{label}</span>
    </Link>
  )
}
