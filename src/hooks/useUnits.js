import { useLiveQuery } from 'dexie-react-hooks'
import { getSettings } from '../db/db.js'

/**
 * Display unit mode from settings ('metric' | 'imperial').
 * Quantities are always stored in metric; this only affects display.
 */
export function useUnitsMode() {
  const s = useLiveQuery(() => getSettings(), [])
  return s?.units === 'imperial' ? 'imperial' : 'metric'
}
