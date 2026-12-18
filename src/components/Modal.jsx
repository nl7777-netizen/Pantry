import React, { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// Stack of open modal ids so Escape only closes the topmost one
// (previously every open modal closed at once — e.g. the icon picker
// closed the item form behind it too).
const modalStack = []
let modalSeq = 0

export default function Modal({ title, onClose, children, wide = false, footer }) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const id = ++modalSeq
    modalStack.push(id)
    const onKey = (e) => {
      if (e.key === 'Escape' && modalStack[modalStack.length - 1] === id) onCloseRef.current?.()
    }
      window.addEventListener('keydown', onKey)
      document.body.style.overflow = 'hidden'
      return () => {
        const i = modalStack.indexOf(id)
        if (i !== -1) modalStack.splice(i, 1)
        window.removeEventListener('keydown', onKey)
        // Only release the scroll lock when the last modal closes — nested
        // modals (e.g. IconPicker inside ItemForm) must not re-enable page
        // scrolling behind a still-open outer modal.
        if (modalStack.length === 0) document.body.style.overflow = ''
      }
    }, [])

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative w-full ${wide ? 'md:max-w-2xl' : 'md:max-w-md'} max-h-[92dvh] md:max-h-[85dvh] flex flex-col bg-cream rounded-t-3xl md:rounded-3xl shadow-pop animate-popin`}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            className="w-8 h-8 rounded-full bg-white shadow-sm flex items-center justify-center text-ink/50 hover:text-ink"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5 grow">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-creamdark shrink-0 bg-white/60 rounded-b-3xl">{footer}</div>}
      </div>
    </div>
  )
}
