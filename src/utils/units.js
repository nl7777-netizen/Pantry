// Metric-first units with an optional imperial display toggle.
// Quantities are always STORED in metric; conversion is display-only.
export const UNITS = [
  { id: 'g', metric: 'g', imperial: 'oz', factor: 0.035274 },
  { id: 'kg', metric: 'kg', imperial: 'lb', factor: 2.20462 },
  { id: 'mL', metric: 'mL', imperial: 'fl oz', factor: 0.033814 },
  { id: 'L', metric: 'L', imperial: 'cup', factor: 4.22675 },
  { id: 'pcs', metric: 'pcs', imperial: 'pcs', factor: 1 },
  { id: 'pack', metric: 'pack', imperial: 'pack', factor: 1 },
  { id: 'bottle', metric: 'bottle', imperial: 'bottle', factor: 1 },
  { id: 'jar', metric: 'jar', imperial: 'jar', factor: 1 },
  { id: 'can', metric: 'can', imperial: 'can', factor: 1 },
  { id: 'bag', metric: 'bag', imperial: 'bag', factor: 1 },
]

export const UNIT_IDS = UNITS.map((u) => u.id)

export function unitLabel(unitId, mode = 'metric') {
  const u = UNITS.find((x) => x.id === unitId) || UNITS[0]
  return mode === 'imperial' ? u.imperial : u.metric
}

function convertQty(qty, unitId, mode = 'metric') {
  const u = UNITS.find((x) => x.id === unitId) || UNITS[0]
  if (mode !== 'imperial' || u.factor === 1) return qty
  return qty * u.factor
}

/** Round a quantity to 2 decimals (never negative). Single source for every
 *  qty write so stored values stay clean (1.5 kg, not 1.4999999999999998). */
export const roundQty = (n) => Math.max(0, Math.round((Number(n) || 0) * 100) / 100)

export function fmtQty(qty, unitId, mode = 'metric') {
  let v = convertQty(qty, unitId, mode)
  const u = UNITS.find((x) => x.id === unitId) || UNITS[0]
  // Imperial conversions invent long decimals ("25.36 fl oz"); one decimal
  // reads better on a shelf label. Fractions of a unit keep two decimals so
  // a 1 g spice still shows "0.04 oz" instead of "0 oz".
  if (mode === 'imperial' && u.factor !== 1) {
    v = Math.abs(v) < 1 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10
  }
  let label = unitLabel(unitId, mode)
  if (mode === 'imperial' && label === 'cup' && v !== 1) label = 'cups'
  return `${v} ${label}`
}
