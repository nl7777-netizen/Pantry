# Architecture

React 18 + Vite 5 + Tailwind PWA. HashRouter (GitHub Pages compatible).
Dexie (IndexedDB) — fully offline-first; demo data seeds on first run.

## Data model (`src/db/db.js`)

- DB `PantryDB`, schema version 3.
- `items` — stock items (qty stored in metric, 2-dp rounding via `roundQty`).
- `catalog` — known products (barcode index, name/brand, shelf life, icon).
- `zones` — fixed storage layout: **Fridge, Freezer, Pantry** (v3 removed
  Rack/Counter and all custom zones; the Zones manager UI is gone).
- `shelves` — empty legacy store (v3 migration clears it and tombstones it;
  kept in the schema so old backups/syncs still load).
- `shopping` — shopping list entries.
- `receipts` (v2) — receipt history `{id, store, date, total, lines[], image, createdAt}`.
- `tombstones` — soft-delete records per collection; Gist sync uses them so
  deleted zones/shelves/receipts can't be resurrected by a merge.
- `settings` — deep-merged via `setSettings()` (never a raw `put`).

### v3 migration (2026-12-18)

On upgrade: every item/catalog/shopping entry moves to `pantry`, shelves are
cleared (item `shelfId` nulled + tombstoned), non-canonical zones are deleted
and tombstoned, and `settings.view` is dropped. Fresh installs simply seed the
three canonical zones.

## Navigation

- **Stock is the home screen** (`/#` renders `Inventory`; `/#/inventory` kept
  as an alias). Single icon grid — the list/board views and the view toggle
  were removed in the 2026-12-18 simplification.
- Bottom nav: **Stock / Shopping / Cook** (3 tabs). Settings lives behind a
  gear icon in the header (desktop + mobile).
- Routes: `/` (Stock), `/shopping`, `/cook`, `/settings`, `/inventory`
  (alias), `/catalog` (orphaned, kept for old links).
- Stock page extras: one-tap "N items expiring soon or expired" banner,
  zone chips (All/Fridge/Freezer/Pantry), status chips (All/Expiring/Low/Out),
  sort select. Settings tabs: AI & Connection, Sync & Backup, Preferences,
  Data (the Zones tab is gone). The Data tab hosts the destructive ops:
  clear demo data, **Clear pantry & shopping list** (tombstoned items +
  shopping clear via `clearPantryAndShopping()`, warning modal with exact
  counts before it runs), and full local wipe.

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
  gemini → local LLM fallback), configured in Settings → AI. The local LLM
  is the user's **Brilliance (Radiance)** server — `qwen4-35b-a3b`,
  OpenAI-compatible, `http://127.0.0.1:8000/v1` (see
  [[Local LLM & LAN]]).
- **Sync/backup**: Gist sync (`src/services/sync/gist.js`, receipts shipped
  without images to keep payloads small) and JSON export/import
  (`src/services/sync/backup.js`).

## LAN server (`scripts/lan-server.mjs`, `npm run lan`)

Zero-dependency Node server for phone-on-same-Wi-Fi use: serves `dist/`
(SPA fallback) on `0.0.0.0:8080` and reverse-proxies `/v1/*` to
`http://127.0.0.1:8000` on the same origin — one URL fixes CORS *and* the
HTTPS mixed-content block. `/healthz` reports upstream; a dead Radiance
yields a 502 with a clear message. Starts hidden at logon via
`scripts/lan-server-start.vbs` + a Startup-folder shortcut (no admin
needed); the pre-existing firewall rule for `pi-node\current\node.exe`
(TCP any port, Private+Public) already covers 8080. Details:
[[Local LLM & LAN]].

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
