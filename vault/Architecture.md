# Architecture

React 18 + Vite 5 + Tailwind PWA. HashRouter (GitHub Pages compatible).
Dexie (IndexedDB) — fully offline-first; demo data seeds on first run.

## Data model (`src/db/db.js`)

- DB `PantryDB`, schema version 2.
- `items` — stock items (qty stored in metric, 2-dp rounding via `roundQty`).
- `catalog` — known products (barcode index, name/brand, shelf life, icon).
- `zones` / `shelves` — storage layout (Fridge, Freezer, Pantry, Rack, Counter).
- `shopping` — shopping list entries.
- `receipts` (v2) — receipt history `{id, store, date, total, lines[], image, createdAt}`.
- `tombstones` — soft-delete records per collection; Gist sync uses them so
  deleted zones/shelves/receipts can't be resurrected by a merge.
- `settings` — deep-merged via `setSettings()` (never a raw `put`).

## Key flows

- **Snap & Identify** (`src/services/ai/identify.js`, `SnapFlow.jsx`):
  internal catalog → Open Food Facts barcode → vision AI. A barcode-only
  path exists (no photo needed).
- **Receipts** (`src/services/ai/receipts.js`, `ReceiptFlow.jsx`): photo →
  AI extraction (store/date/total/lines) or manual "Type items" fallback →
  editable confirm → add to stock (catalog match keeps zone/unit/shelf-life
  and stores the price) or to the shopping list. History on the Shopping
  page (last 5, re-add, delete).
- **AI routing** (`src/services/ai/providers.js`): tasks `identify`,
  `receipt`, `recipes` each route via `settings.ai.routing` (default
  gemini → LM Studio fallback), configured in Settings → AI.
- **Sync/backup**: Gist sync (`src/services/sync/gist.js`, receipts shipped
  without images to keep payloads small) and JSON export/import
  (`src/services/sync/backup.js`).

## Conventions

- Freshness states: `'fresh' | 'soon' | 'expired'`
  (`src/utils/freshness.js`; local-date helpers `todayStr(offsetDays)` /
  `addDays` — never bare `new Date()` for date-only math).
- Units: stored metric; imperial display is a conversion only
  (`src/utils/units.js`, `useUnits` hook, `fmtQty(qty, unit, mode)`).
- Modals: stack-based (`Modal.jsx`) — Escape closes only the topmost.
- UI classes: `btn`, `btn-primary`, `btn-soft`, `btn-danger`, `card`,
  `field`, `chip`/`chip-on`/`chip-off`; palette `terra-*`, `cream`, `ink`.
- Dexie: only query on indexed keys; use `.modify()` sweeps for
  non-indexed fields.
