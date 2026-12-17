import React, { useMemo, useState } from 'react'
import { Search, Check, Camera, ImageIcon } from 'lucide-react'
import { ICONS, CATEGORIES, FoodIcon, TINTS } from '../data/icons.jsx'
import Modal from './Modal.jsx'

/**
 * Searchable icon picker: pick an icon + background tint.
 * When `hasPhoto` is set (the record carries a product photo thumbnail) the
 * user can also toggle between the photo thumbnail and the clean icon view.
 * onPick({ iconId, tint, useThumb? })
 */
export default function IconPicker({
  initialIconId = 'box',
  initialTint = '',
  hasPhoto = false,
  useThumb = true,
  thumbUrl = null,
  onPick,
  onClose,
}) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [tint, setTint] = useState(initialTint)
  const [iconId, setIconId] = useState(initialIconId)
  const [showPhoto, setShowPhoto] = useState(hasPhoto ? useThumb : true)

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return ICONS.filter((ic) => {
      if (cat && ic.cat !== cat) return false
      if (!t) return true
      return (
        ic.label.toLowerCase().includes(t) ||
        ic.kw.some((k) => k.toLowerCase().includes(t))
      )
    })
  }, [q, cat])

  return (
    <Modal title="Pick an icon" onClose={onClose} wide footer={
      <div className="flex gap-2">
        <button className="btn-soft flex-1" onClick={onClose}>Cancel</button>
        <button className="btn-primary flex-1" onClick={() => onPick({ iconId, tint, useThumb: hasPhoto ? showPhoto : undefined })}>Use icon</button>
      </div>
    }>
      {/* Live preview */}
      <div className="flex items-center gap-3 mb-3">
        <span className="w-16 h-16 rounded-2xl bg-white shadow-card flex items-center justify-center overflow-hidden">
          {hasPhoto && showPhoto && thumbUrl ? (
            <img src={thumbUrl} alt="" className="w-16 h-16 object-cover" />
          ) : (
            <FoodIcon iconId={iconId} tint={tint} size={56} />
          )}
        </span>
        <div className="text-sm text-ink/60">
          This is how the item will look on cards.
        </div>
      </div>

      {/* Photo vs clean-icon view (only when a product photo exists) */}
      {hasPhoto && (
        <div className="flex items-center gap-1 bg-white rounded-xl p-1 w-fit shadow-sm mb-3">
          <button
            className={`btn px-3 py-1.5 text-xs ${showPhoto ? 'bg-terra-500 text-white' : 'text-ink/50'}`}
            onClick={() => setShowPhoto(true)}
          >
            <Camera size={13} /> Photo thumbnail
          </button>
          <button
            className={`btn px-3 py-1.5 text-xs ${!showPhoto ? 'bg-terra-500 text-white' : 'text-ink/50'}`}
            onClick={() => setShowPhoto(false)}
          >
            <ImageIcon size={13} /> Clean icon
          </button>
        </div>
      )}

      {/* Tint swatches */}
      <div className="flex items-center gap-1.5 flex-wrap mb-3">
        <span className="text-xs font-bold text-ink/50 mr-1">Tint</span>
        {TINTS.map((t) => (
          <button
            key={t || 'none'}
            onClick={() => setTint(t)}
            aria-label={t ? `tint ${t}` : 'no tint'}
            className={`w-7 h-7 rounded-full border-2 transition active:scale-90 ${
              tint === t ? 'border-terra-500 scale-110' : 'border-creamdark'
            }`}
            style={{ background: t || 'white' }}
          >
            {tint === t && <Check size={12} className="mx-auto text-ink/70" />}
          </button>
        ))}
      </div>

      {/* Search + category chips */}
      <div className="relative mb-2">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" />
        <input
          autoFocus
          className="field pl-9"
          placeholder="Search: milk, salmon, soy sauce…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-2">
        <button className={cat === '' ? 'chip-on' : 'chip-off'} onClick={() => setCat('')}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c.id} className={cat === c.id ? 'chip-on' : 'chip-off'} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5 max-h-[38dvh] overflow-y-auto pr-1">
        {list.map((ic) => (
          <button
            key={ic.id}
            title={ic.label}
            onClick={() => setIconId(ic.id)}
            className={`aspect-square rounded-xl flex items-center justify-center transition active:scale-90 ${
              iconId === ic.id ? 'bg-terra-100 ring-2 ring-terra-400' : 'bg-white hover:bg-creamdark/40'
            }`}
          >
            <FoodIcon iconId={ic.id} tint={tint} size={34} title={ic.label} />
          </button>
        ))}
        {!list.length && <p className="col-span-full text-center text-sm text-ink/40 py-6">No icons match “{q}”</p>}
      </div>
    </Modal>
  )
}
