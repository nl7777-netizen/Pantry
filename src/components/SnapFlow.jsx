import React, { useRef, useState, useEffect } from 'react'
import { Camera, Upload, ScanBarcode, Sparkles, Loader2, AlertTriangle, ImagePlus } from 'lucide-react'
import Modal from './Modal.jsx'
import BarcodeScanner from './BarcodeScanner.jsx'
import IconPicker from './IconPicker.jsx'
import { FoodIcon } from '../data/icons.jsx'
import { matchIcon } from '../data/iconMatcher.js'
import { compressImage, makeThumb, blobUrl } from '../services/image.js'
import { identifyProduct, lookupBarcode } from '../services/ai/identify.js'
import { providerName, fallbackHint } from '../services/ai/providers.js'
import { saveCatalogRecord } from '../services/inventory.js'
import { db, uid } from '../db/db.js'
import { todayStr } from '../utils/freshness.js'
import { UNITS, roundQty } from '../utils/units.js'
import { safeUrl } from '../utils/safeUrl.js'
import { useToast } from './Toast.jsx'

const STEPS = {
  pick: 'Pick a photo, scan a barcode, or snap one',
  catalog: 'Checking your internal catalog…',
  off: 'Checking Open Food Facts by barcode…',
  ai: 'Asking the AI to identify the product…',
  'off-enrich': 'Enriching with Open Food Facts…',
  done: 'Done',
}

export default function SnapFlow({ zones = [], settings, onAdded, onClose }) {
  const toast = useToast()
  const fileRef = useRef(null)
  const camRef = useRef(null)
  const [phase, setPhase] = useState('pick') // pick | work | confirm
  const [step, setStep] = useState('pick')
  const [photo, setPhoto] = useState(null) // dataUrl
  const [barcode, setBarcode] = useState('')
  const [showScanner, setShowScanner] = useState(false)
  const [showIconPicker, setShowIconPicker] = useState(false)
  const [error, setError] = useState('')
  const [fromCatalog, setFromCatalog] = useState(false)
  const [source, setSource] = useState('')
  const [form, setForm] = useState(null) // editable product fields
  const [thumbUrl, setThumbUrl] = useState(null)

  // Release the thumbnail object URL when it is replaced or the flow closes —
  // blob URLs are never GC'd until explicitly revoked.
  useEffect(() => () => { if (thumbUrl) URL.revokeObjectURL(thumbUrl) }, [thumbUrl])

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const handleFile = async (file) => {
    if (!file) return
    setError('')
    try {
      const { dataUrl } = await compressImage(file, 1024, 0.75)
      setPhoto(dataUrl)
      await runPipeline(dataUrl, barcode)
    } catch (e) {
      setError(e.message)
    }
  }

  // Shared tail of the pipeline: fill the confirm form from a result.
  const applyResult = async (res, image) => {
    setFromCatalog(Boolean(res.fromCatalog))
    setSource(res.source)
    if (res.fellBackFrom) {
      toast(`${providerName(res.fellBackFrom)} failed — ${res.provider === 'lm' ? 'Local AI' : 'Gemini'} identified the product instead. ${fallbackHint(res.fellBackError)}`, { timeout: 12000 })
    }
    const p = res.product
    // only the three canonical zones are allowed; anything else (stale AI
    // output, old catalog rows) falls back to Pantry
    const z0 = p.zone || p.storageZone || 'pantry'
    const zone = !zones.length || zones.some((zn) => zn.id === z0) ? z0 : 'pantry'
    setForm({
      id: p.id || '',
      barcode: p.barcode || '',
      brand: p.brand || '',
      name: p.name || '',
      packSize: p.packSize || '',
      unit: p.unit || 'pcs',
      category: p.category || '',
      zone,
      shelfLifeUnopenedDays: p.shelfLifeUnopenedDays ?? 30,
      shelfLifeOpenedDays: p.shelfLifeOpenedDays ?? 3,
      url: p.url || '',
      iconId: p.iconId || matchIcon(p.name, p.category) || 'box',
      tint: p.tint || '',
      thumb: p.thumb || null,
      qty: 1,
    })
    // thumbnail from the photo (or OFF image)
    try {
      const src = p.thumb || p.offImage || image
      if (src) {
        const blob = await makeThumb(src, 256)
        setForm((f) => ({ ...f, thumb: blob }))
        setThumbUrl(blobUrl(blob))
      }
    } catch {
      /* thumb is optional (remote OFF images taint the canvas) */
    }
    setPhase('confirm')
  }

  const runPipeline = async (image, code) => {
    setPhase('work')
    setStep('catalog')
    try {
      const res = await identifyProduct({
        image,
        barcode: code,
        settings,
        onStep: (s) => setStep(s),
      })
      await applyResult(res, image)
    } catch (e) {
      setError(e.message)
      setPhase('pick')
    }
  }

  // Barcode-only path: catalog + Open Food Facts, no AI needed.
  const runBarcodeOnly = async (code) => {
    setPhase('work')
    setStep('catalog')
    try {
      const res = await lookupBarcode(code, (s) => setStep(s))
      await applyResult(res, null)
    } catch (e) {
      setError(e.message)
      setPhase('pick')
    }
  }

  const confirm = async ({ saveToCatalog = true } = {}) => {
    if (!form?.name) return toast('Give the product a name first')
    try {
      let cat = null
      if (saveToCatalog) {
        cat = await saveCatalogRecord(form)
      }
      const zone = form.zone || 'pantry'
      const itemId = uid()
      await db.items.add({
        id: itemId,
        catalogId: cat?.id || form.id || null,
        name: form.name,
        iconId: cat?.iconId || form.iconId,
        tint: cat?.tint || form.tint,
        thumb: cat?.thumb || form.thumb,
        qty: Number(form.qty) > 0 ? roundQty(form.qty) : 1,
        unit: form.unit,
        zoneId: zone,
        shelfId: null,
        useThumb: true,
        purchaseDate: todayStr(0),
        expiryDate: todayStr(Number(form.shelfLifeUnopenedDays) || 30),
        opened: false,
        lowStock: 1,
        notes: form.notes || '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      toast(`${form.name} added${saveToCatalog ? ' & saved to catalog' : ''}`)
      onAdded?.()
      onClose()
    } catch (e) {
      toast(`Could not save: ${e.message}`)
    }
  }

  // ─────────────── Phase: pick ───────────────
  if (phase === 'pick') {
    return (
      <Modal title="Snap & Identify" onClose={onClose}>
        <p className="text-sm text-ink/60 mb-4 leading-relaxed">
          Add a grocery in seconds. The app checks your <b>internal catalog</b> first (instant, offline),
          then <b>Open Food Facts</b> by barcode, then your <b>AI provider</b> with online search grounding.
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
          <button className="btn-soft flex-col gap-1.5 py-4" onClick={() => setShowScanner(true)}>
            <ScanBarcode size={22} className="text-terra-500" />
            <span className="text-xs">Scan barcode</span>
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
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs font-bold text-ink/50 shrink-0">Barcode</span>
          <input
            className="field"
            placeholder="Type or scan (optional)"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !photo && barcode.trim()) runBarcodeOnly(barcode.trim())
            }}
          />
        </div>
        {barcode.trim() && !photo && (
          <button className="btn-soft w-full mb-3" onClick={() => runBarcodeOnly(barcode.trim())}>
            <ScanBarcode size={15} className="text-terra-500" /> Identify by barcode (no photo needed)
          </button>
        )}
        {photo && (
          <div className="flex items-center gap-3">
            <img src={photo} alt="Selected" className="w-16 h-16 rounded-xl object-cover ring-1 ring-creamdark" />
            <button className="btn-soft text-xs" onClick={() => { setPhoto(null); setBarcode('') }}>
              Change photo
            </button>
          </div>
        )}
        {error && (
          <div className="mt-3 flex items-start gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2.5 text-xs leading-relaxed">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {showScanner && (
          <BarcodeScanner
            onScan={(code) => {
              setShowScanner(false)
              setBarcode(code)
              if (photo) runPipeline(photo, code)
              else runBarcodeOnly(code)
            }}
            onClose={() => setShowScanner(false)}
          />
        )}
      </Modal>
    )
  }

  // ─────────────── Phase: work ───────────────
  if (phase === 'work') {
    return (
      <Modal title="Identifying…" onClose={onClose}>
        <div className="py-10 flex flex-col items-center gap-4">
          <Loader2 size={36} className="animate-spin text-terra-500" />
          <p className="text-sm font-semibold text-ink/70 text-center min-h-[2.5rem]">{STEPS[step] || 'Working…'}</p>
          {photo && <img src={photo} alt="" className="w-20 h-20 rounded-xl object-cover opacity-70" />}
        </div>
      </Modal>
    )
  }

  // ─────────────── Phase: confirm ───────────────
  return (
    <Modal
      title={fromCatalog ? 'Recognized from catalog' : 'Confirm product'}
      onClose={onClose}
      wide
      footer={
        <div className="flex gap-2">
          <button className="btn-soft" onClick={() => setPhase('pick')}>Start over</button>
          <button className="btn-soft flex-1" onClick={() => confirm({ saveToCatalog: false })}>
            Add item only
          </button>
          <button className="btn-primary flex-1" onClick={() => confirm({ saveToCatalog: true })}>
            <Sparkles size={15} /> Save + add
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={() => setShowIconPicker(true)}
          className="w-16 h-16 rounded-2xl bg-white shadow-card flex items-center justify-center relative shrink-0"
          title="Change icon"
        >
          {thumbUrl ? (
            <img src={thumbUrl} alt="" className="w-16 h-16 rounded-2xl object-cover" />
          ) : (
            <FoodIcon iconId={form.iconId} tint={form.tint} size={56} />
          )}
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-terra-500 text-white flex items-center justify-center">
            <ImagePlus size={13} />
          </span>
        </button>
        <div className="min-w-0">
          <p className="font-bold truncate">{form.name}</p>
          {form.brand && <p className="text-xs text-ink/50 truncate">{form.brand}</p>}
          <p className="text-[11px] text-ink/45 mt-1">
            {source}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <label className="col-span-2 text-xs font-bold text-ink/50">
          Name
          <input className="field mt-1" value={form.name} onChange={(e) => setF('name', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Brand
          <input className="field mt-1" value={form.brand} onChange={(e) => setF('brand', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Pack size
          <input className="field mt-1" value={form.packSize} onChange={(e) => setF('packSize', e.target.value)} placeholder="e.g. 500 g" />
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
          Quantity
          <input type="number" min="0" className="field mt-1" value={form.qty} onChange={(e) => setF('qty', Number(e.target.value))} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Storage zone
          <select className="field mt-1" value={form.zone} onChange={(e) => setF('zone', e.target.value)}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-ink/50">
          Shelf life (unopened, days)
          <input type="number" min="0" className="field mt-1" value={form.shelfLifeUnopenedDays} onChange={(e) => setF('shelfLifeUnopenedDays', Number(e.target.value))} />
        </label>
        <label className="text-xs font-bold text-ink/50">
          Shelf life (opened, days)
          <input type="number" min="0" className="field mt-1" value={form.shelfLifeOpenedDays} onChange={(e) => setF('shelfLifeOpenedDays', Number(e.target.value))} />
        </label>
        {/* Render-side guard: catalog rows written before the AI-boundary
            fix (or synced from an old device) may still carry a javascript:
            URL — never let it reach href. */}
        {safeUrl(form.url) && (
          <a className="col-span-2 text-xs text-terra-600 underline truncate" href={safeUrl(form.url)} target="_blank" rel="noreferrer">
            {safeUrl(form.url)}
          </a>
        )}
      </div>

      {showIconPicker && (
        <IconPicker
          initialIconId={form.iconId}
          initialTint={form.tint}
          onPick={({ iconId, tint }) => {
            setF('iconId', iconId)
            setF('tint', tint)
            setShowIconPicker(false)
          }}
          onClose={() => setShowIconPicker(false)}
        />
      )}
    </Modal>
  )
}
