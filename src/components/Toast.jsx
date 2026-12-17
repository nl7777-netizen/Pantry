import React, { createContext, useCallback, useContext, useRef, useState } from 'react'
import { Check, Undo2, X } from 'lucide-react'

const ToastCtx = createContext(() => {})

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts((ts) => ts.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    ({ message, action, timeout = 4200 }) => {
      const id = ++idRef.current
      setToasts((ts) => [...ts.slice(-2), { id, message, action }])
      if (timeout > 0) setTimeout(() => dismiss(id), timeout)
      return id
    },
    [dismiss]
  )

  const toast = useCallback(
    (message, opts = {}) => push({ message, ...opts }),
    [push]
  )

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-2 w-[min(94vw,420px)] pb-safe">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fadeup w-full bg-ink text-white rounded-2xl shadow-pop px-4 py-3 flex items-center gap-3 text-sm"
          >
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                className="btn bg-white/15 text-amber-300 px-3 py-1.5 text-xs"
                onClick={() => {
                  t.action.fn()
                  dismiss(t.id)
                }}
              >
                <Undo2 size={14} />
                {t.action.label}
              </button>
            )}
            <button className="text-white/50 hover:text-white" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

export function ToastCheck({ message }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Check size={14} className="text-green-400" />
      {message}
    </span>
  )
}
