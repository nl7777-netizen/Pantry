import React, { useEffect, useRef, useState } from 'react'
import { Camera, Search, Trash2, Link2 } from 'lucide-react'
import Modal from './Modal.jsx'
import IconPicker from './IconPicker.jsx'
import SnapFlow from './SnapFlow.jsx'
import { ConsumePresets } from './Items.jsx'
import { FoodIcon } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { db, uid } from '../db/db.js'
import { todayStr, addDays, fmtDate } from '../utils/freshness.js'
import { UNITS, unitLabel } from '../utils/units.js'
import { deleteItem } from '../services/inventory.js'
import { useToast } from './Toast.jsx'

const norm = (s) => String(s || '').toLowerCase().trim()

export default function ItemForm({ item, zones = [], settings, onSaved, onClose }) {
  const toast = useToast()
  const isEdit = Boolean(item?.id)
  const [showSnap, setShowSnap] = useState(false)
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [catQuery, setCatQuery] = useState('')
  const [catalog, setCatalog] = useState([])
  const [form, setForm] = useState(() => ({
    catalogId: item?.catalogId || '',
    name: item?.name || '',
    iconId: item?.iconId || 'box',
    tint: item?.tint || '',
    thumb: item?.thumb || null,
    qty: item?.qty ?? 1,
    unit: item?.unit || 'pcs',
    zoneId: item?.zoneId || zones[0]?.id || 'pantry',
    shelfId: item?.shelfId || '',
    purchaseDate: item?.purchaseDate || todayStr(0),
    expiryDate: item?.expiryDate || '',
    opened: item?.opened || false,
    lowStock: item?.lowStock ?? 1,
    notes: item?.notes || '',
    useThumb: item?.useThumb !== false,
  }))

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  // Auto-icon when the name changes and the user hasn't customized it yet
  const iconTouched = useRef(false)
  const applyName = (name) => {
    setForm((f) => {
      const next = { ...f, name }
      if (!iconTouched.current) {
        const auto = matchIcon(name)
        if (auto) next.iconId = auto
      }
      return next
    })
  }

  // Catalog quick-pick results
  useEffect(() => {
    const t = norm(catQuery)
    if (t.length < 2) return setCatalog([])
    db.catalog
      .filter((c) => norm(c.name).includes(t) || norm(c.brand).includes(t) || (c.barcode && c.barcode.includes(t)))
      .limit(6)
      .toArray()
      .then(setCatalog)
  }, [catQuery])

  // Object-URL preview of the saved product photo (icon-button & picker preview).
  const [thumbPreview, setThumbPreview] = useState(null)
  useEffect(() => {
    if (!form.thumb) return setThumbPreview(null)
    const u = URL.createObjectURL(form.thumb)
    setThumbPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [form.thumb])

  const [shelves, setShelves] = useState([])
  useEffect(() => {
    let live = true
    db.shelves
      .where('zoneId')
      .equals(form.zoneId)
      .toArray()
      .then((s) => live && setShelves(s))
    return () => {
      live = false
    }
  }, [form.zoneId])

  const pickCatalog = (c) => {
    setCatalog([])
    setCatQuery('')
    setForm((f) => ({
      ...f,
      catalogId: c.id,
      name: c.name,
      iconId: c.iconId,
      tint: c.tint,
      thumb: c.thumb,
      useThumb: c.useThumb !== false,
      unit: c.unit,
      zoneId: c.zone || f.zoneId,
      expiryDate: c.shelfLifeUnopenedDays ? todayStr(c.shelfLifeUnopenedDays) : f.expiryDate,
    }))
  }

  // "Opened vs Unopened" — auto-adjust the recommended use-by from the catalog:
  // opened → use the opened shelf life counted from today; unopened → the
  // unopened shelf life counted from the purchase date (when known).
  const findCatalogFor = async (f) => {
    if (f.catalogId) return (await db.catalog.get(f.catalogId)) || null
    return (await db.catalog.filter((c) => norm(c.name) === norm(f.name)).first()) || null
  }

  const toggleOpened = async (checked) => {
    setF('opened', checked)
    const cat = await findCatalogFor({ ...form, opened: checked })
    if (checked) {
      if (cat?.shelfLifeOpenedDays) {
        const d = todayStr(Number(cat.shelfLifeOpenedDays))
        setF('expiryDate', d)
        toast(`Opened — use-by adjusted to ${fmtDate(d)}`)
      }
    } else if (cat?.shelfLifeUnopenedDays && form.purchaseDate) {
      const restored = addDays(form.purchaseDate, Number(cat.shelfLifeUnopenedDays))
      if (restored) {
        setF('expiryDate', restored)
        toast(`Use-by reset to unopened shelf life (${fmtDate(restored)})`)
      }
    }
  }

  const save = async () => {
    if (!form.name.trim()) return toast('Name is required')
    const rec = {
      ...form,
      shelfId: form.shelfId || null,
      qty: Math.max(0, Number(form.qty) || 0),
      lowStock: Math.max(0, Number(form.lowStock) || 0),
      updatedAt: Date.now(),
    }
    if (isEdit) {
      await db.items.update(item.id, rec)
      toast(`${rec.name} updated`)
    } else {
      await db.items.add({ id: uid(), createdAt: Date.now(), ...rec })
      toast(`${rec.name} added`)
    }
    onSaved?.()
    onClose()
  }

  const remove = async () => {
    if (!window.confirm(`Delete "${item.name}"?`)) return
    await deleteItem(item)
    toast(`${item.name} deleted`)
    onSaved?.()
    onClose()
  }

  return (
    <Modal
      title={isEdit ? `Edit · ${item.name}` : 'Add item'}
      onClose={onClose}
      wide
      footer={
        <div className="flex gap-2">
          {isEdit && (
            <button className="btn-danger" onClick={remove}>
              <Trash2 size={15} /> Delete
            </button>
          )}
          <button className="btn-soft flex-1" onClick={() => setShowSnap(true)}>
            <Camera size={15} /> Snap & Identify
          </button>
          <button className="btn-primary flex-1" onClick={save}>
            {isEdit ? 'Save changes' : 'Add to stock'}
          </button>
        </div>
      }
    >
      {/* Catalog quick-pick (add mode) */}
      {!isEdit && (
        <div className="mb-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
            <input
              className="field pl-8"
              placeholder="Quick-pick from catalog (2+ chars)…"
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
            />
          </div>
          {catalog.length > 0 && (
            <div className="mt-1.5 rounded-xl overflow-hidden border border-creamdark bg-white">
              {catalog.map((c) => (
                <button
                  key={c.id}
                  className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-creamdark/40 text-left border-b border-creamdark last:border-0"
                  onClick={() => pickCatalog(c)}
                >
                  <FoodIcon iconId={c.iconId} tint={c.tint} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold truncate">{c.name}</span>
                    <span className="block text-[11px] text-ink/45 truncate">
                      {c.brand || '—'} · {c.packSize || c.unit}
                    </span>
                  </span>
                  <Link2 size={14} className="text-ink/30" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Icon + name */}
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={() => {
            iconTouched.current = true
            setShowIconPicker(true)
          }}
          className="w-14 h-14 rounded-2xl bg-white shadow-card flex items-center justify-center shrink-0 overflow-hidden"
          title="Change icon"
        >
          {form.thumb && form.useThumb !== false && thumbPreview ? (
            <img src={thumbPreview} alt="" className="w-14 h-14 object-cover" />
          ) : (
            <FoodIcon iconId={form.iconId} tint={form.tint} size={48} />
          )}
        </button>
        <div className="flex-1 min-w-0">
          <label className="text-xs font-bold text-ink/50">
            Display name
            <input
              className="field mt-1"
              value={form.name}
              onChange={(e) => applyName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  save()
                }
              }}
              placeholder="e.g. Chicken breast"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <label className="text-xs font-bold text-ink/50">
          Quantity
          <input type="number" min="0" step="any" className="field mt-1" value={form.qty} onChange={(e) => setF('qty', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Unit
          <select className="field mt-1" value={form.unit} onChange={(e) => setF('unit', e.target.value)}>
            {UNITS.map((u) => (
              <option key={u.id} value={u.id}>{u.metric}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Storage zone
          <select className="field mt-1" value={form.zoneId} onChange={(e) => { setF('zoneId', e.target.value); setF('shelfId', '') }}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Sub-shelf
          <select className="field mt-1" value={form.shelfId} onChange={(e) => setF('shelfId', e.target.value)}>
            <option value="">— none —</option>
            {shelves.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Purchased
          <input type="date" className="field mt-1" value={form.purchaseDate} onChange={(e) => setF('purchaseDate', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Expiry / best before
          <input type="date" className="field mt-1" value={form.expiryDate} onChange={(e) => setF('expiryDate', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Low-stock threshold
          <input type="number" min="0" className="field mt-1" value={form.lowStock} onChange={(e) => setF('lowStock', e.target.value)} />
        </label>
        <label className="flex items-end gap-2 pb-1 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-terra-500" checked={form.opened} onChange={(e) => toggleOpened(e.target.checked)} />
          <span className="text-xs font-bold text-ink/50">Opened
            <span className="block font-normal text-ink/40">adjusts use-by from catalog</span>
          </span>
        </label>
        <label className="col-span-2 text-xs font-bold text-ink/50">
          Notes
          <textarea className="field mt-1" rows={2} value={form.notes} onChange={(e) => setF('notes', e.target.value)} placeholder="Optional…" />
        </label>
      </div>

      {isEdit && (
        <div className="mt-3">
          <p className="text-xs font-bold text-ink/50 mb-1.5">Quick consume</p>
          <ConsumePresets item={{ ...item, ...form }} onDone={onClose} />
        </div>
      )}

      {showSnap && (
        <SnapFlow zones={zones} settings={settings} onAdded={onSaved} onClose={() => setShowSnap(false)} />
      )}
      {showIconPicker && (
        <IconPicker
          initialIconId={form.iconId}
          initialTint={form.tint}
          hasPhoto={Boolean(form.thumb)}
          useThumb={form.useThumb !== false}
          thumbUrl={thumbPreview}
          onPick={({ iconId, tint, useThumb }) => {
            setF('iconId', iconId)
            setF('tint', tint)
            if (useThumb !== undefined) setF('useThumb', useThumb)
            setShowIconPicker(false)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}
    </Modal>
  )
}
