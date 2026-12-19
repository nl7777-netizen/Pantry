const DAY = 86400000

export function daysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((d.getTime() - today.getTime()) / DAY)
}

/**
 * Traffic-light freshness.
 *  - expired: past due (red)
 *  - soon:    within 5 days (amber)
 *  - fresh:   beyond that (green)
 */
export function freshness(item, now = new Date()) {
  const days = daysUntil(item.expiryDate, now)
  if (days === null) return { state: 'fresh', days: null, label: 'No date' }
  if (days < 0)
    return { state: 'expired', days, label: days === -1 ? 'Expired 1d ago' : `Expired ${-days}d ago` }
  if (days === 0) return { state: 'soon', days, label: 'Use today' }
  if (days <= 5) return { state: 'soon', days, label: `${days}d left` }
  return { state: 'fresh', days, label: `${days}d` }
}

export const FRESHNESS_STYLE = {
  fresh: { dot: 'bg-green-500', badge: 'bg-green-100 text-green-800', ring: 'ring-green-300' },
  soon: { dot: 'bg-amber-500', badge: 'bg-amber-100 text-amber-800', ring: 'ring-amber-300' },
  expired: { dot: 'bg-red-500', badge: 'bg-red-100 text-red-700', ring: 'ring-red-300' },
}

export function todayStr(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Add n days to a YYYY-MM-DD string; returns '' if the input isn't a date. */
export function addDays(dateStr, n) {
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return ''
  d.setDate(d.getDate() + n)
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function fmtDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Compact date for dense rows: "29 Dec", with the year only when it differs. */
export function fmtDateShort(dateStr, now = new Date()) {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return '—'
  const base = d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`
}
