import React, { useRef, useState } from 'react'
import {
  Camera, Upload, Loader2, AlertTriangle, Plus, Trash2, Check, PackagePlus, ShoppingCart, PencilLine,
} from 'lucide-react'
import Modal from './Modal.jsx'
import { compressImage } from '../services/image.js'
import { extractReceipt } from '../services/ai/receipts.js'
import { providerOrder, providerName, fallbackHint } from '../services/ai/providers.js'
import { addReceiptLinesToStock, addReceiptLinesToShopping } from '../services/inventory.js'
import { db, uid } from '../db/db.js'
import { UNITS } from '../utils/units.js'
import { useToast } from './Toast.jsx'

const STEPS = {
  extract: 'Reading the receipt…',
}

// Every line carries a stable id so React keys survive reordering/deletion
// (index keys made the edit inputs jump between rows).
const emptyLine = () => ({ id: uid(), name: '', qty: 1, unit: 'pcs', price: 0 })

/**
 * Scan or upload a grocery receipt.
 *  - AI (Gemini / local LLM) extracts the product lines from the photo
 *  - lines are editable before anything is saved
 *  - "Add to stock" restocks the items (catalog-aware); "Add to shopping list"
 *    queues them instead. The receipt itself is kept in history.
 */
export default function ReceiptFlow({ zones = [], settings, onDone, onClose }) {
  const toast = useToast()
  const camRef = useRef(null)
  const fileRef = useRef(null)
  const [phase, setPhase] = useState('pick') // pick | work | confirm
  const [step, setStep] = useState('extract')
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [store, setStore] = useState('')
  const [date, setDate] = useState('')
  const [total, setTotal] = useState(0)
  const [lines, setLines] = useState([])
  const [source, setSource] = useState('')
  // Pantry first — same default as batch restock and the item form; zones[0]
  // is the Fridge, which is the wrong home for most shelf-stable lines.
  const [zone, setZone] = useState(zones.find((z) => z.id === 'pantry')?.id || zones[0]?.id || 'pantry')
  const [busy, setBusy] = useState(false)

  const hasAi = providerOrder(settings, 'receipt').length > 0

  const setLine = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)))

  const handleFile = async (file) => {
    if (!file) return
    setError('')
    try {
      const { dataUrl } = await compressImage(file, 1024, 0.75)
      setPhoto(dataUrl)
      if (!hasAi) throw new Error('No AI provider configured — enter the items manually instead.')
      setPhase('work')
      setStep('extract')
      const res = await extractReceipt({ image: dataUrl, settings })
      setStore(res.store)
      setDate(res.date)
      setTotal(res.total)
      setLines(res.lines.map((l) => ({ ...l, id: uid() })))
      setSource(res.provider === 'gemini' ? 'Gemini AI' : 'Local AI')
      if (res.fellBackFrom) {
        toast(`${providerName(res.fellBackFrom)} failed — ${res.provider === 'gemini' ? 'Gemini' : 'Local AI'} read the receipt instead. ${fallbackHint(res.fellBackError)}`, { timeout: 12000 })
      }
      setPhase('confirm')
    } catch (e) {
      setError(e.message)
      setPhase('pick')
    }
  }

  const startManual = () => {
    setError('')
    setLines([emptyLine()])
    setSource('Manual entry')
    setPhase('confirm')
  }

  const finish = async (mode) => {
    const good = lines.filter((l) => l.name.trim())
    if (!good.length) return toast('Add at least one product line first')
    setBusy(true)
    try {
      // keep the receipt in history (image + final lines)
      await db.receipts.add({
        id: uid(),
        store: store || 'Receipt',
        date: date || '',
        total: Number(total) || 0,
        lines: good,
        image: photo,
        createdAt: Date.now(),
      })
      if (mode === 'stock') {
        const n = await addReceiptLinesToStock(good, zone)
        toast(`${n} item${n > 1 ? 's' : ''} added to stock`)
      } else {
        const n = await addReceiptLinesToShopping(good)
        toast(`${n} item${n > 1 ? 's' : ''} added to shopping list`)
      }
      onDone?.()
      onClose()
    } catch (e) {
      toast(`Could not save: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  // ─────────────── Phase: pick ───────────────
  if (phase === 'pick') {
    return (
      <Modal title="Scan a receipt" onClose={onClose}>
        <p className="text-sm text-ink/60 mb-4 leading-relaxed">
          Snap or upload a grocery receipt — the AI reads out every product, then you restock the lot in one tap.
          {hasAi ? '' : ' No AI provider is configured, so you can type the items manually.'}
        </p>
        <div className="grid grid-cols-3 gap-2 mb-3">
          <button className="btn-soft flex-col gap-1.5 py-4" onClick={() => camRef.current?.click()}>
            <Camera size={22} className="text-terra-500" />
            <span className="text-xs">Take photo</span>
          </button>
          <button className="btn-soft flex-col gap-1.5 py-4" onClick={() => fileRef.current?.click()}>
            <Upload size={22} className="text-terra-500" />
            <span className="text-xs">Upload</span>
          </button>
          <button className="btn-soft flex-col gap-1.5 py-4" onClick={startManual}>
            <PencilLine size={22} className="text-terra-500" />
            <span className="text-xs">Type items</span>
          </button>
        </div>
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // allow re-selecting the same file
            handleFile(f)
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // allow re-selecting the same file
            handleFile(f)
          }}
        />
        {photo && (
          <div className="flex items-center gap-3 mb-3">
            <img src={photo} alt="Receipt" className="w-16 h-16 rounded-xl object-cover ring-1 ring-creamdark" />
            <button className="btn-soft text-xs" onClick={() => setPhoto(null)}>
              Change photo
            </button>
          </div>
        )}
        {error && (
          <div className="mt-1 flex items-start gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2.5 text-xs leading-relaxed">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </Modal>
    )
  }

  // ─────────────── Phase: work ───────────────
  if (phase === 'work') {
    return (
      <Modal title="Reading receipt…" onClose={onClose}>
        <div className="py-10 flex flex-col items-center gap-4">
          <Loader2 size={36} className="animate-spin text-terra-500" />
          <p className="text-sm font-semibold text-ink/70 text-center min-h-[2.5rem]">{STEPS[step] || 'Working…'}</p>
          {photo && <img src={photo} alt="" className="w-24 h-24 rounded-xl object-cover opacity-70" />}
        </div>
      </Modal>
    )
  }

  // ─────────────── Phase: confirm ───────────────
  const validCount = lines.filter((l) => l.name.trim()).length
  return (
    <Modal
      title="Receipt items"
      onClose={onClose}
      wide
      footer={
        <div className="flex gap-2">
          <button className="btn-soft flex-1" onClick={() => finish('shopping')} disabled={busy || !validCount}>
            <ShoppingCart size={15} /> To shopping list
          </button>
          <button className="btn-primary flex-1" onClick={() => finish('stock')} disabled={busy || !validCount}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <PackagePlus size={15} />} Add {validCount} to stock
          </button>
        </div>
      }
    >
      {/* Receipt meta */}
      <div className="flex items-center gap-3 mb-3">
        {photo && <img src={photo} alt="" className="w-14 h-14 rounded-xl object-cover ring-1 ring-creamdark shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="font-bold truncate">{store || 'Receipt'}</p>
          <p className="text-[11px] text-ink/45">
            {source}
            {date && <span className="ml-1.5">{date}</span>}
            {total > 0 && <span className="ml-1.5 font-bold text-ink/60">· ${total}</span>}
          </p>
        </div>
        <button className="btn-soft px-2.5 py-1.5 text-[11px] shrink-0" onClick={() => setPhase('pick')}>
          Start over
        </button>
      </div>

      {/* Lines */}
      <div className="space-y-1.5 mb-3">
        {lines.map((l, i) => (
          <div key={l.id} className="flex items-center gap-1.5">
            <input
              className="field flex-1 min-w-0"
              placeholder="Product name"
              value={l.name}
              onChange={(e) => setLine(i, 'name', e.target.value)}
            />
            <input
              className="field w-14 text-center"
              type="number"
              min="0"
              step="0.01"
              value={l.qty}
              onChange={(e) => setLine(i, 'qty', Number(e.target.value))}
              aria-label="Quantity"
            />
            <select
              className="field w-16"
              value={l.unit}
              onChange={(e) => setLine(i, 'unit', e.target.value)}
              aria-label="Unit"
            >
              {UNITS.map((u) => (
                <option key={u.id} value={u.id}>{u.metric}</option>
              ))}
            </select>
            <input
              className="field w-16 text-right"
              type="number"
              min="0"
              step="0.01"
              value={l.price}
              onChange={(e) => setLine(i, 'price', Number(e.target.value))}
              aria-label="Price"
              title="Unit price"
            />
            <button
              className="text-ink/25 hover:text-red-500 shrink-0"
              onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
              aria-label="Remove line"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-1">
        <button className="btn-soft px-2.5 py-1.5 text-[11px]" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          <Plus size={13} /> Add line
        </button>
        <span className="text-[11px] text-ink/40 ml-auto">
          {validCount} of {lines.length} lines
        </span>
      </div>

      <label className="text-xs font-bold text-ink/50 block">
        Zone for new products
        <select className="field mt-1" value={zone} onChange={(e) => setZone(e.target.value)}>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>{z.name}</option>
          ))}
        </select>
      </label>
      <p className="text-[11px] text-ink/45 mt-2 leading-relaxed">
        Products already in your catalog keep their zone, unit and shelf life. The receipt is saved to
        Shopping → Recent receipts so you can re-add it later.
      </p>

      {validCount > 0 && (
        <p className="text-[11px] text-green-700 font-semibold flex items-center gap-1 mt-2">
          <Check size={12} /> Ready to restock {validCount} item{validCount > 1 ? 's' : ''}
        </p>
      )}
    </Modal>
  )
}
