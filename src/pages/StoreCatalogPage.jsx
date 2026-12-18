import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ShoppingCart, PackagePlus, Store, Info, Download, ArrowLeft } from 'lucide-react'
import { db, uid } from '../db/db.js'
import { FoodIcon, CATEGORIES, categoryById } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { todayStr } from '../utils/freshness.js'
import { useToast } from '../components/Toast.jsx'
import {
  loadStoreCatalog,
  getStoreCatalogMeta,
  searchStoreProducts,
  getStoreNames,
  importStoreProduct,
  importStore,
} from '../services/storeCatalog.js'

const STORE_COLORS = {
  Woolworths: 'bg-green-600/10 text-green-700',
  Coles: 'bg-blue-600/10 text-blue-700',
  Aldi: 'bg-amber-500/15 text-amber-700',
  'Tong Li': 'bg-rose-500/10 text-rose-700',
}

/** Product thumbnail: prefer the store image, fall back to the category icon. */
function Thumb({ p }) {
  const [err, setErr] = useState(false)
  const cat = categoryById[p.category]
  if (p.imageUrl && !err) {
    return (
      <img
        src={p.imageUrl}
        alt=""
        loading="lazy"
        onError={() => setErr(true)}
        className="w-full h-full object-contain p-2 bg-white"
      />
    )
  }
  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{ background: cat ? `${cat.color}1f` : 'rgba(0,0,0,0.04)' }}
    >
      <FoodIcon iconId={matchIcon(p.name, p.category) || 'box'} size={40} />
    </div>
  )
}

function priceLabel(p) {
  if (p.priceDisplay) return p.priceDisplay
  if (typeof p.price === 'number') return `$${p.price.toFixed(2)}`
  return ''
}

export default function StoreCatalogPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [meta, setMeta] = useState(null)
  const [stores, setStores] = useState([])
  const [q, setQ] = useState('')
  const [store, setStore] = useState('')
  const [category, setCategory] = useState('')
  const [results, setResults] = useState([])
  const [busyKey, setBusyKey] = useState('')
  const [showNotices, setShowNotices] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([loadStoreCatalog(), getStoreCatalogMeta(), getStoreNames()])
      .then(([d, m, s]) => {
        if (cancelled) return
        setData(d)
        setMeta(m)
        setStores(s)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Reactive in-bundle search (no network — the catalog is bundled).
  useEffect(() => {
    let cancelled = false
    searchStoreProducts(q, { store, category, limit: 80 }).then((r) => {
      if (!cancelled) setResults(r)
    })
    return () => {
      cancelled = true
    }
  }, [q, store, category, data])

  const add = async (p, mode) => {
    const key = `${mode}:${p.store}:${p.name}`
    setBusyKey(key)
    try {
      const row = await importStoreProduct(p)
      if (!row) return
      if (mode === 'stock') {
        await db.items.add({
          id: uid(),
          catalogId: row.id,
          name: row.name,
          iconId: row.iconId,
          tint: row.tint,
          thumb: row.thumb,
          qty: 1,
          unit: row.unit,
          zoneId: row.zone || 'pantry',
          shelfId: null,
          purchaseDate: todayStr(0),
          expiryDate: todayStr(row.shelfLifeUnopenedDays || 30),
          opened: false,
          lowStock: 1,
          notes: '',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        })
        toast(`${p.name} added to stock`)
      } else {
        toast(row.created ? `${p.name} saved to catalog` : `${p.name} already in catalog — details refreshed`)
      }
    } catch (e) {
      toast('Could not save that product')
    } finally {
      setBusyKey('')
    }
  }

  const importAll = async () => {
    if (!store) return
    if (!window.confirm(`Import all ${store} products from the bundled catalog into your product catalog?`)) return
    setBusyKey('import-all')
    try {
      const r = await importStore(store)
      toast(`Imported ${r.created} ${store} products${r.refreshed ? ` · ${r.refreshed} already present` : ''}`)
    } catch (e) {
      toast('Import failed')
    } finally {
      setBusyKey('')
    }
  }

  const notices = useMemo(() => {
    if (!meta) return []
    const out = []
    const src = meta.sources || {}
    out.push({
      kind: 'info',
      text: 'Woolworths & Tong Li are curated from common products — their sites have no usable live data (Woolworths is offline after a cyber attack; Tong Li has no product site).',
    })
    if (src.aldi && src.aldi.status !== 'ok') {
      out.push({ kind: 'warn', text: `Aldi live data was unavailable when this catalog was built (${src.aldi.note || src.aldi.status}) — Aldi shows curated products only.` })
    }
    if (src.coles && src.coles.status !== 'ok') {
      out.push({ kind: 'warn', text: `Coles live data was unavailable when this catalog was built (${src.coles.note || src.coles.status}) — Coles shows curated products only.` })
    }
    return out
  }, [meta])

  if (!data) {
    return (
      <div className="py-16 text-center text-ink/50">
        <Store size={32} className="mx-auto mb-3 opacity-40" />
        Loading store catalog…
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button className="btn-soft px-2.5 py-2" onClick={() => navigate(-1)} aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Store products</h1>
          <p className="text-sm text-ink/50">
            {data.total} products across {stores.length} supermarkets — search, then add to your catalog or stock.
          </p>
        </div>
      </div>

      {/* Source notices */}
      {(notices.length > 0 || meta) && (
        <div className="card p-3">
          <button
            className="w-full flex items-center gap-2 text-sm font-semibold text-ink/70"
            onClick={() => setShowNotices((v) => !v)}
          >
            <Info size={15} />
            About these products
            {meta && (
              <span className="ml-auto text-[11px] font-normal text-ink/40">
                built {new Date(meta.generatedAt).toLocaleDateString()}
              </span>
            )}
          </button>
          {showNotices && (
            <div className="mt-2 space-y-1.5">
              {notices.map((n, i) => (
                <p
                  key={i}
                  className={`text-xs rounded-lg px-2.5 py-1.5 ${n.kind === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-creamdark/40 text-ink/60'}`}
                >
                  {n.text}
                </p>
              ))}
              <p className="text-[11px] text-ink/40 px-1">
                Prices &amp; images come from live store data when it was reachable at build time; otherwise they’re
                omitted. Scanning a barcode still checks Open Food Facts online.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Search + filters */}
      <div className="card p-3 space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
          <input
            className="field pl-9"
            placeholder="Search products… e.g. milk, rice, salmon"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button className={store === '' ? 'chip-on' : 'chip-off'} onClick={() => setStore('')}>
            All stores
          </button>
          {stores.map((s) => (
            <button key={s} className={store === s ? 'chip-on' : 'chip-off'} onClick={() => setStore(store === s ? '' : s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select className="field w-auto text-xs py-1.5" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          {store && (
            <button
              className="btn-soft text-xs px-3 py-1.5 ml-auto"
              onClick={importAll}
              disabled={busyKey === 'import-all'}
            >
              <Download size={13} />
              {busyKey === 'import-all' ? 'Importing…' : `Import all ${store}`}
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {results.length === 0 ? (
        <div className="py-12 text-center text-ink/45 text-sm">
          No products match. Try a different term, or clear the filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {results.map((p) => {
            const cat = categoryById[p.category]
            const key = `cat:${p.store}:${p.name}`
            const stockKey = `stock:${p.store}:${p.name}`
            return (
              <div key={`${p.store}:${p.sourceId}:${p.name}`} className="card overflow-hidden flex flex-col">
                <div className="h-28 border-b border-creamdark/60">
                  <Thumb p={p} />
                </div>
                <div className="p-3 flex flex-col gap-1.5 flex-1">
                  <div className="flex items-start gap-1.5">
                    <span className={`chip text-[10px] px-2 py-0.5 border-0 ${STORE_COLORS[p.store] || 'bg-creamdark/50 text-ink/60'}`}>
                      {p.store}
                    </span>
                    {cat && (
                      <span className="chip text-[10px] px-2 py-0.5 border-0" style={{ background: `${cat.color}1f`, color: cat.color }}>
                        {cat.label}
                      </span>
                    )}
                    {p.live && <span className="chip text-[10px] px-2 py-0.5 border-0 bg-emerald-500/10 text-emerald-700">live</span>}
                  </div>
                  <div>
                    <p className="font-semibold text-sm leading-tight">{p.name}</p>
                    <p className="text-xs text-ink/50">
                      {[p.brand, p.packSize].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {priceLabel(p) && <p className="text-sm font-bold text-terra-600">{priceLabel(p)}</p>}
                  <div className="mt-auto flex gap-1.5 pt-1">
                    <button
                      className="btn-soft text-xs px-2.5 py-1.5 flex-1"
                      onClick={() => add(p, 'catalog')}
                      disabled={busyKey === key}
                    >
                      <PackagePlus size={13} />
                      {busyKey === key ? '…' : 'Catalog'}
                    </button>
                    <button
                      className="btn-primary text-xs px-2.5 py-1.5 flex-1"
                      onClick={() => add(p, 'stock')}
                      disabled={busyKey === stockKey}
                    >
                      <ShoppingCart size={13} />
                      {busyKey === stockKey ? '…' : 'Stock'}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}