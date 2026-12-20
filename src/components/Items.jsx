import React, { useEffect, useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { FoodIcon } from '../data/icons.jsx'
import { freshness, FRESHNESS_STYLE, fmtDateShort } from '../utils/freshness.js'
import { fmtQty } from '../utils/units.js'
import { changeQty, deleteItem, undoDeleteItem } from '../services/inventory.js'
import { blobUrl } from '../services/image.js'
import { useToast } from './Toast.jsx'
import { useUnitsMode } from '../hooks/useUnits.js'

export function FreshnessBadge({ item, compact = false }) {
  const f = freshness(item)
  const st = FRESHNESS_STYLE[f.state]
  if (item.qty === 0)
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold bg-red-50 text-red-600">
        Out of stock
      </span>
    )
  // A green "500d" badge on shelf-stable stock drowns the amber/red badges
  // that actually need attention — stay silent beyond 60 days.
  if (f.state === 'fresh' && f.days != null && f.days > 60) return null
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${st.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
      {!compact && f.label}
    </span>
  )
}

/** Local mirror of an item so +/- updates render instantly. */
export function useLiveItem(item) {
  const [live, setLive] = useState(item)
  useEffect(() => setLive(item), [item])
  return [live, setLive]
}

function Thumb({ item, size = 44 }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let u = null
    if (item.thumb && item.useThumb !== false) {
      u = blobUrl(item.thumb)
      if (u) setUrl(u)
    } else setUrl(null)
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [item.thumb, item.useThumb])
  if (url)
    return (
      <img
        src={url}
        alt={item.name}
        className="rounded-xl object-cover ring-1 ring-creamdark"
        style={{ width: size, height: size }}
      />
    )
  return (
    <span className="flex items-center justify-center" style={{ width: size, height: size }}>
      <FoodIcon iconId={item.iconId} tint={item.tint} size={size} />
    </span>
  )
}

/** Sensible +/- increments per unit — ±1 g on a 500 g pack is meaningless. */
const STEP_BY_UNIT = { g: 50, kg: 0.5, mL: 100, L: 0.5 }
const stepFor = (unit) => STEP_BY_UNIT[unit] || 1

function QtyControls({ item, onUpdated }) {
  const toast = useToast()
  const mode = useUnitsMode()
  const [busy, setBusy] = useState(false)

  const apply = async (next, opts = {}) => {
    const prev = { ...item }
    setBusy(true)
    try {
      const { item: updated, shoppingAdded } = await changeQty(item.id, next, opts)
      toast(`${updated.name} → ${fmtQty(updated.qty, updated.unit, mode)}`, {
        action: {
          label: 'Undo',
          fn: () => changeQty(item.id, prev.qty, { undoable: false }),
        },
      })
      if (shoppingAdded) toast(`Added to shopping list`)
      onUpdated?.(updated)
    } catch (e) {
      toast(`Could not update: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  const btn =
    'flex items-center justify-center rounded-lg bg-white border border-creamdark shadow-sm active:scale-90 transition text-ink/70 disabled:opacity-30 w-7 h-7'
  return (
    <div className="flex items-center gap-1">
      <button className={btn} onClick={() => apply(item.qty - stepFor(item.unit))} disabled={busy || item.qty === 0} aria-label="Decrease">
        <Minus size={14} />
      </button>
      <span className="min-w-[3.4rem] text-center text-sm font-bold tabular-nums">{fmtQty(item.qty, item.unit, mode)}</span>
      <button className={btn} onClick={() => apply(item.qty + stepFor(item.unit))} disabled={busy} aria-label="Increase">
        <Plus size={14} />
      </button>
    </div>
  )
}

/** Grid card — big icon, quick scan, 1-tap controls. */
export function ItemCard({ item, zones = {}, onEdit, onDelete }) {
  const [live, setLive] = useLiveItem(item)
  const toast = useToast()
  const zone = zones[live.zoneId]

  const remove = async () => {
    const prev = { ...live }
    try {
      await deleteItem(prev)
      toast(`${prev.name} deleted`, { action: { label: 'Undo', fn: () => undoDeleteItem(prev) } })
      onDelete?.(prev)
    } catch (e) {
      toast(`Could not delete: ${e.message}`)
    }
  }

  return (
    <div className="card p-3 flex flex-col gap-2 animate-fadeup">
      <div className="flex items-start gap-2">
        <button onClick={() => onEdit?.(live)} className="shrink-0" aria-label={`Edit ${live.name}`}>
          <Thumb item={live} size={48} />
        </button>
        {/* Name stays on ONE line (ellipsised; full name in title) so long
            product names never wrap into the trash button's space. */}
        <button
          onClick={() => onEdit?.(live)}
          className="min-w-0 flex-1 text-left"
          title={live.name}
        >
          <p className="font-bold text-sm leading-tight truncate">{live.name}</p>
        </button>
        <button onClick={remove} className="text-ink/25 hover:text-red-500 shrink-0" aria-label="Delete item">
          <Trash2 size={15} />
        </button>
      </div>
      {/* The qty number sits on its own second line, directly under the name. */}
      <QtyControls item={live} onUpdated={setLive} />
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] text-ink/45 truncate">
          {zone?.name || '—'}
          {live.price != null && live.price > 0 && <span className="text-ink/60 font-semibold"> · ${live.price}</span>}
        </span>
        <FreshnessBadge item={live} />
        {live.opened && live.qty > 0 && (
          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 rounded-full px-1.5 py-0.5">opened</span>
        )}
      </div>
    </div>
  )
}

/** Compact list row — the "list" alternative to the ItemCard grid tile. */
export function ItemRow({ item, zones = {}, onEdit, onDelete }) {
  const [live, setLive] = useLiveItem(item)
  const toast = useToast()
  const zone = zones[live.zoneId]

  const remove = async () => {
    const prev = { ...live }
    try {
      await deleteItem(prev)
      toast(`${prev.name} deleted`, { action: { label: 'Undo', fn: () => undoDeleteItem(prev) } })
      onDelete?.(prev)
    } catch (e) {
      toast(`Could not delete: ${e.message}`)
    }
  }

  return (
    <div className="card px-3 py-2 flex items-center gap-2.5 animate-fadeup">
      <button onClick={() => onEdit?.(live)} className="shrink-0">
        <Thumb item={live} size={38} />
      </button>
      <div className="min-w-0 flex-1">
        <button onClick={() => onEdit?.(live)} className="text-left w-full">
          <p className="font-semibold text-sm truncate">{live.name}</p>
          <p className="text-[11px] text-ink/45 truncate">
            {zone?.name || '—'} · {live.expiryDate ? `due ${fmtDateShort(live.expiryDate)}` : 'no date'}
            {live.price != null && live.price > 0 && <span className="text-ink/60 font-semibold"> · ${live.price}</span>}
          </p>
        </button>
      </div>
      <FreshnessBadge item={live} compact />
      <QtyControls item={live} onUpdated={setLive} />
      <button onClick={remove} className="text-ink/25 hover:text-red-500 shrink-0" aria-label="Delete item">
        <Trash2 size={15} />
      </button>
    </div>
  )
}

/** Quick-consume presets (Used half / Finished) shown inside the edit sheet. */
export function ConsumePresets({ item, onDone }) {
  const toast = useToast()
  const mode = useUnitsMode()
  const [busy, setBusy] = useState(false)
  // Fractional units (g/kg/mL/L) can use half of a single unit; countable
  // units (pcs/pack/…) only make sense with 2 or more.
  const weighable = ['g', 'kg', 'mL', 'L'].includes(item.unit)
  const half = Math.round((item.qty / 2) * 100) / 100
  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        className="btn-soft text-xs"
        disabled={busy || item.qty < 1 || (item.qty <= 1 && !weighable)}
        onClick={async () => {
          const prev = item.qty
          setBusy(true)
          try {
            const { item: updated } = await changeQty(item.id, half, { markOpened: true })
            toast(`${updated.name}: used half (${fmtQty(half, updated.unit, mode)} left)`, {
              action: { label: 'Undo', fn: () => changeQty(item.id, prev, { undoable: false }) },
            })
            onDone?.(updated)
          } catch (e) {
            toast(`Could not update: ${e.message}`)
          } finally {
            setBusy(false)
          }
        }}
      >
        Used half
      </button>
      <button
        className="btn-danger text-xs"
        disabled={busy}
        onClick={async () => {
          const prev = item.qty
          setBusy(true)
          try {
            const { item: updated, shoppingAdded } = await changeQty(item.id, 0)
            toast(`${updated.name} finished`, {
              action: { label: 'Undo', fn: () => changeQty(item.id, prev, { undoable: false }) },
            })
            if (shoppingAdded) toast('Added to shopping list')
            onDone?.(updated)
          } catch (e) {
            toast(`Could not update: ${e.message}`)
          } finally {
            setBusy(false)
          }
        }}
      >
        Finished
      </button>
    </div>
  )
}
