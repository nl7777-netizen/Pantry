import React, { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { ScanLine } from 'lucide-react'
import Modal from './Modal.jsx'

/**
 * Live barcode scanner (EAN/UPC/QR) using html5-qrcode.
 * onScan(code) — called with the first detected code.
 */
export default function BarcodeScanner({ onScan, onClose }) {
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')
  const scannerRef = useRef(null)
  const doneRef = useRef(false)

  const submitManual = () => {
    const code = manual.trim()
    if (!code || doneRef.current) return
    doneRef.current = true
    onScan?.(code)
  }

  useEffect(() => {
    const elId = 'pantry-bc-region'
    let cancelled = false

    const start = async () => {
      const scanner = new Html5Qrcode(elId)
      scannerRef.current = scanner
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 230, height: 150 } },
          (text) => {
            if (cancelled || doneRef.current) return
            doneRef.current = true
            stop().catch(() => {})
            onScan?.(text)
          },
          () => {} // per-frame decode misses are normal
        )
        // The modal may have closed while the camera was still initializing:
        // the cleanup's stop() ran before the scanner was running (and was
        // swallowed), so stop it now — otherwise the camera stream stays live
        // with no UI on screen and the camera light stays on.
        if (cancelled) stop()
      } catch (e) {
        if (!cancelled) {
          setError(
            'Camera unavailable. ' +
              (e?.message?.includes('Permission')
                ? 'Allow camera access for this site, then retry.'
                : 'Use photo upload instead — the AI can still identify the product.')
          )
        }
      }
    }

    const stop = () =>
      scannerRef.current
        ?.stop()
        .then(() => scannerRef.current.clear())
        .catch(() => {})

    // small delay so the region div is mounted
    const t = setTimeout(start, 60)
    return () => {
      cancelled = true
      clearTimeout(t)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Modal title="Scan a barcode" onClose={onClose}>
      <div className="relative rounded-2xl overflow-hidden bg-ink/90 aspect-[4/3] flex items-center justify-center">
        <div id="pantry-bc-region" className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover" />
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-6 bg-ink/85">
            <p className="text-white/90 text-sm text-center leading-relaxed">{error}</p>
          </div>
        )}
        {!error && (
          <div className="absolute top-3 inset-x-0 flex justify-center">
            <span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-xs font-semibold rounded-full px-3 py-1">
              <ScanLine size={13} /> Point at the barcode
            </span>
          </div>
        )}
      </div>
      {/* Manual entry fallback (camera unavailable / code hard to read) */}
      <div className="flex items-center gap-2 mt-3">
        <input
          className="field"
          inputMode="numeric"
          placeholder="…or type the code"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitManual()}
        />
        <button className="btn-soft px-3 py-2 text-xs shrink-0" onClick={submitManual} disabled={!manual.trim()}>
          Use
        </button>
      </div>
      <p className="text-xs text-ink/50 mt-3 leading-relaxed">
        Works best with good lighting. EAN-13, UPC, Code-128 and QR are supported. After a scan the app
        checks the internal catalog and Open Food Facts instantly.
      </p>
    </Modal>
  )
}
