// Unit tests for the shopping-row repair helper (pure module, no browser
// needed). Regression guard for the "can't add items to the shopping list"
// bug: a single nameless shopping row made every add fail silently.
// Usage: node scripts/unit-shopping-repair.mjs
import { repairShoppingName, repairShoppingNames } from '../src/db/shoppingRepair.js'

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

const catalog = [
  { id: 'c1', name: 'Full Cream Milk 1L' },
  { id: 'c2', name: '  Sourdough Bread ' },
]

// valid rows untouched
const ok1 = { id: 's1', name: 'Milk' }
check('valid name untouched', repairShoppingName(ok1, catalog) === false && ok1.name === 'Milk')

// whitespace-only name -> catalog recovery
const ws = { id: 's2', name: '   ', catalogId: 'c1' }
check('whitespace name recovered from catalog', repairShoppingName(ws, catalog) === true && ws.name === 'Full Cream Milk 1L')

// missing name + catalogId -> catalog name (trimmed)
const missing = { id: 's3', catalogId: 'c2' }
check('missing name recovered from catalog', repairShoppingName(missing, catalog) === true && missing.name === 'Sourdough Bread')

// missing name, no catalogId -> visible placeholder
const orphan = { id: 's4' }
check('orphan row gets placeholder', repairShoppingName(orphan, catalog) === true && orphan.name === 'Item')

// unresolvable catalogId -> placeholder
const badcat = { id: 's5', catalogId: 'nope' }
check('unresolvable catalogId gets placeholder', repairShoppingName(badcat, catalog) === true && badcat.name === 'Item')

// numeric name stringified (information preserved)
const num = { id: 's6', name: 5 }
check('numeric name stringified', repairShoppingName(num, catalog) === true && num.name === '5')

// valid but untrimmed name trimmed in place
const sp = { id: 's7', name: ' Eggs ' }
check('valid name trimmed', repairShoppingName(sp, catalog) === true && sp.name === 'Eggs')

// bulk repair counts only changed rows
const rows = [{ id: 'a', name: 'A' }, { id: 'b' }, { id: 'c', name: '', catalogId: 'c1' }]
check('bulk repair counts changes',
  repairShoppingNames(rows, catalog) === 2 &&
  rows[0].name === 'A' && rows[1].name === 'Item' && rows[2].name === 'Full Cream Milk 1L')

// junk input never throws
check('junk input safe', repairShoppingNames(null) === 0 && repairShoppingName(null) === false && repairShoppingName(42) === false)

const failed = results.filter((r) => !r.ok)
console.log(failed.length ? `\n${failed.length} FAILED` : '\nAll passed')
process.exit(failed.length ? 1 : 0)