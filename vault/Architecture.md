# Architecture

React 18 + Vite 5 + Tailwind PWA. HashRouter (GitHub Pages compatible).
Dexie (IndexedDB) — fully offline-first; demo data seeds on first run.

## Data model (`src/db/db.js`)

- DB `PantryDB`, schema version 5.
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

### v4 migration — zone invariant (2026-12-18)

v3 only cleaned zones on the device it ran on; a later Gist sync or backup
import could resurrect old zone rows (remote-only ids had no local tombstone
to block them). The three-zone rule is now enforced on every write path by
`sanitizeZoneState()` (sync merge + import). The v4 migration clears any
leftovers already sitting on disk and tombstones them.

### v5 migration — shopping name repair (2026-12-19)

A shopping row with a missing/non-string `name` used to make every add fail
silently (the dedupe filter called `.toLowerCase()` on it) and could crash
the shopping page render. Read/write paths are now defensive
(`shoppingRepair.js`); the migration heals rows already on disk: real name
recovered from the catalog when the row has a `catalogId`, else the visible
`Item` placeholder. Nothing is deleted.

## Navigation

- **Stock is the home screen** (`/#` renders `Inventory`; `/#/inventory` kept
  as an alias). Icon grid by default; the list/board views were removed in
  the 2026-12-18 simplification, then a tiles/list toggle was restored
  (2026-12-19, `f90e524`) and persisted via `settings.view`.
- Bottom nav: **Stock / Shopping / Cook** (3 tabs). The Cook tab routes to
  `/assistant` (recipe & meal assistant) — there is no `/cook` route.
  Settings lives behind a gear icon in the header (desktop + mobile).
- Routes: `/` (Stock), `/shopping`, `/assistant` (Cook tab), `/settings`,
  `/inventory` (alias), `/catalog` (orphaned, kept for old links). Unknown
  paths hit the catch-all and redirect to Stock.
- Stock page extras: one-tap "N items expiring soon or expired" banner,
  zone chips (All/Fridge/Freezer/Pantry), toggle-style status chips
  (Expiring/Low/Out — tap again to clear; there is no "All" status chip),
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
  (`src/services/sync/backup.js`). IndexedDB stores product/catalog thumbs
  as Blobs, but `JSON.stringify` flattens a Blob to `{}` — so both paths
  serialize thumbs to data URLs on the way out and rehydrate them back to
  Blobs on the way in (fixed 2026-12-19; before that, imports and sync
  write-backs white-screened the app). Legacy `{}` rows revive as `null`
  (icon fallback); their bytes are unrecoverable either way.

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
- Crash safety: a top-level `ErrorBoundary` (`src/components/ErrorBoundary.jsx`)
  wraps the app in `main.jsx` — any render/effect crash shows a recovery
  screen instead of a white screen. `blobUrl()` returns `null` for non-Blobs
  instead of throwing.
- UI classes: `btn`, `btn-primary`, `btn-soft`, `btn-danger`, `card`,
  `field`, `chip`/`chip-on`/`chip-off`; palette `terra-*`, `cream`, `ink`.
- Dexie: only query on indexed keys; use `.modify()` sweeps for
  non-indexed fields.
