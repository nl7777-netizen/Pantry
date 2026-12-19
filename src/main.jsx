import React from 'react'
import ReactDOM from 'react-dom/client'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import App from './App.jsx'
import './index.css'
import { seedIfEmpty } from './db/seed.js'
import { db } from './db/db.js'

/**
 * Storage watchdog — if the local database never opens (e.g. another tab or
 * window still holds an older PantryDB version, blocking this page's
 * upgrade), every page would sit on "Loading…" forever with no clue why.
 * Surface a persistent, actionable notice instead; hide it again if the
 * open eventually succeeds.
 */
function showStorageNotice() {
  if (document.getElementById('storage-notice')) return
  const bar = document.createElement('div')
  bar.id = 'storage-notice'
  bar.setAttribute(
    'style',
    'position:fixed;left:0;right:0;bottom:0;z-index:9999;display:flex;gap:10px;' +
      'align-items:center;justify-content:center;text-align:center;' +
      'background:#7c2d12;color:#fff;padding:10px 14px;font:500 13px/1.5 system-ui,sans-serif'
  )
  const span = document.createElement('span')
  span.textContent =
    "Pantry can\u2019t open its local storage \u2014 another tab or window may be holding an older version. " +
    'Close the other Pantry tabs/windows, then reload.'
  const btn = document.createElement('button')
  btn.textContent = 'Reload'
  btn.setAttribute(
    'style',
    'flex:none;background:#fff;color:#7c2d12;border:0;border-radius:8px;padding:6px 14px;font-weight:700;cursor:pointer'
  )
  btn.addEventListener('click', () => window.location.reload())
  bar.append(span, btn)
  document.body.appendChild(bar)
}
function hideStorageNotice() {
  const el = document.getElementById('storage-notice')
  if (el) el.remove()
}

let dbOpened = false
db.on('blocked', showStorageNotice)
db.open().then(
  () => {
    dbOpened = true
    hideStorageNotice()
  },
  (e) => console.warn('database open failed', e && (e.stack || e.message || String(e)))
)
// Watchdog: a blocked open never settles, so if nothing has opened after 15s
// show the notice even if the 'blocked' event somehow didn't fire.
setTimeout(() => {
  if (!dbOpened) showStorageNotice()
}, 15000)

// Seed demo data on first launch (no-op afterwards).
seedIfEmpty().catch((e) => console.warn('seed failed', e))

// Register the PWA service worker (production build only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`
    navigator.serviceWorker.register(swUrl).catch((err) => {
      console.warn('SW registration failed', err)
    })
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
