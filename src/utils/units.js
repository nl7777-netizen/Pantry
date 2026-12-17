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

export function convertQty(qty, unitId, mode = 'metric') {
  const u = UNITS.find((x) => x.id === unitId) || UNITS[0]
  if (mode !== 'imperial' || u.factor === 1) return qty
  return qty * u.factor
}

export function fmtQty(qty, unitId, mode = 'metric') {
  const v = convertQty(qty, unitId, mode)
  const num = Number.isInteger(v) ? v : Math.round(v * 100) / 100
  return `${num} ${unitLabel(unitId, mode)}`
}
