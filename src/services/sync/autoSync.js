import { useEffect } from 'react'
import { getSettings, setSettings } from '../../db/db.js'
import { syncNow } from './gist.js'
import { friendlyError } from '../ai/providers.js'
import { useToast } from '../../components/Toast.jsx'

// Background household sync. The manual "Sync now" button stays; this makes the
// same pull → merge → push happen on its own, so a device edited offline
// converges without anyone remembering to press anything.
//
// Triggers:
//   launch   — ~2 s after the app mounts (let first-run seeding/render settle)
//   focus    — whenever the tab/window becomes visible again (phone wake, app
//              switch, switching back to this device)
//   interval — a gentle sweep every INTERVAL_MS while the app is open AND
//              visible (catches a device left open on a desk)
//
// Guards:
//   - Only runs on a fully configured device (token AND a shared gist ID).
//     Auto-creating a gist here would silently fork the household onto a second
//     gist on any device that pasted a token but not yet a gist ID — the first
//     device must create it once via the manual button, exactly as the setup
//     instructions say.
//   - Honors the "Auto-sync" toggle (settings.sync.autoSync, default on).
//   - One sync at a time (module-level `running`), and never more often than
//     MIN_GAP_MS apart, so rapid focus/blur flapping can't spam the API.
//   - Success is silent: it only refreshes settings.sync.lastSyncAt, which the
//     Settings "Last synced" label renders live. Errors toast, throttled to once
//     per ERR_TOAST_GAP_MS so a persistently bad token can't nag on every focus.

const MIN_GAP_MS = 90_000 // never auto-sync more often than this
const INTERVAL_MS = 15 * 60_000 // periodic sweep while open + visible
const ERR_TOAST_GAP_MS = 5 * 60_000 // throttle auto-sync error toasts
const LAUNCH_DELAY_MS = 2_000 // let seeding + initial render settle first

// Module-level so the guards survive remounts and are shared across instances.
let running = false
let lastAutoAt = 0
let lastErrToastAt = 0

export function useAutoSync() {
  const toast = useToast()

  useEffect(() => {
    let cancelled = false

    const runAutoSync = async () => {
      if (running) return
      if (lastAutoAt && Date.now() - lastAutoAt < MIN_GAP_MS) return
      let settings
      try {
        settings = await getSettings()
      } catch {
        return
      }
      const s = settings.sync || {}
      const token = String(s.token || '').trim()
      const gistId = String(s.gistId || '').trim()
      if (!token || !gistId) return // not fully set up — stay manual
      if (s.autoSync === false) return // user turned auto-sync off
      running = true
      lastAutoAt = Date.now()
      try {
        const res = await syncNow(settings)
        // Refresh the Settings "Last synced" label (its live query reads this
        // field). Safe even if the component unmounted mid-sync — it just
        // records the result.
        await setSettings({ sync: { lastSyncAt: res.at } })
      } catch (e) {
        if (!cancelled && Date.now() - lastErrToastAt > ERR_TOAST_GAP_MS) {
          lastErrToastAt = Date.now()
          toast(`Auto-sync failed: ${friendlyError(e)}`, { timeout: 9000 })
        }
      } finally {
        running = false
      }
    }

    const launchTimer = setTimeout(() => {
      if (!cancelled) runAutoSync()
    }, LAUNCH_DELAY_MS)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') runAutoSync()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') runAutoSync()
    }, INTERVAL_MS)

    return () => {
      cancelled = true
      clearTimeout(launchTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(interval)
    }
  }, [toast])
}