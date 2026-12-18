# Changelog

Dated log of AI session work, newest first. Append a short entry at the end
of every significant session and commit it.

## 2026-12-18 (latest) — View toggle restored + Australian localisation

Two requests shipped in one session:

- **Stock view toggle restored** (`f90e524`): the tiles/list toggle removed in
  `ebf3097` is back — compact list rows (icon, name, zone · due · price,
  freshness badge, qty stepper) beside the icon grid. Preference persists in
  settings (`view: 'tiles' | 'list'`) with an in-session override for instant
  switching; legacy 'grid'/'board' values fall back to tiles.
- **Australian localisation** (`71aaf0a`, `3510d09`, `a5a056e`):
  - Demo catalog rewritten: 21 Australian products — Woolworths (8), Coles
    (4), Aldi (2), Tong Li (5), produce (2) — each carrying a `store` shown
    in batch-add, item-form quick-pick and catalog rows; store is editable in
    the catalog editor and preserved by `saveCatalogRecord` upserts.
  - Australian English: Yoghurt, Biscuit, Prawns, Courgette, Aluminium Foil,
    Lolly, Jam icon labels; `en-AU` date/number formatting (expiry dates,
    catalog last-used, sync timestamp).
  - AI prompts assume an Australian household: meal ideas prefer yoghurt,
    courgette, capsicum, prawns and metric units; receipt parsing expects
    Woolworths/Coles/Aldi/Tong Li receipts in AUD; identify prefers
    Australian brands.
- `npm run build` green; 4 commits pushed to `main`; live bundle verified
  (`index-Bob0orZh.js`, contains 'Tong Li' / 'Aluminium Foil').

## 2026-12-18 (later) — UI simplification for daily use

Wife-feedback pass: the app now has exactly three zones and one home screen.

- **Zones fixed to Fridge / Freezer / Pantry.** DB schema v3 migrates old
  data (items/catalog/shopping → pantry, shelves cleared + tombstoned,
  Rack/Counter/custom zones deleted). Settings → Zones tab and the shelf
  manager removed; "Default view" preference removed.
- **Stock is home** (`/#` → Inventory grid; Dashboard page deleted). Bottom
  nav is Stock / Shopping / Cook; Settings behind a header gear. `/inventory`
  kept as alias, `/catalog` orphaned but routable.
- Stock page simplified: icon grid only (list/board views + toggle removed),
  zone chips All/Fridge/Freezer/Pantry, status chips All/Expiring/Low/Out,
  new one-tap "N items expiring soon or expired" banner.
- Fixes: long item names no longer overlap the delete icon (truncate on the
  edit-button wrapper); item form no longer offers shelves.
- Tests updated (`verify-interactions.mjs` 17/17 pass, `shot-features.mjs`
  shots regenerated); `npm run build` green; pushed to `main`, live bundle
  verified.
- Security decision: user offered a Gemini API key to commit so the wife's
  phone could use AI. **Declined and recorded here**: the repo is public and
  the PWA bundle is public, so any committed key is public forever (git
  history included). Keys stay per-device in browser settings (Settings →
  AI & Connection). If a shared key is ever wanted, it must live behind a
  server-side proxy (e.g. Cloudflare Worker), never in the repo/bundle.
- Free-tier Gemini model question: tested the user's key against live API —
  text + vision work on every current flash/flash-lite model, but Google
  Search grounding (`google_search_retrieval`) returns RESOURCE_EXHAUSTED on
  free keys (no billing). Identify previously always attached grounding, so
  AI identify would fail on a free key. Fix shipped (`401bbf1`): `callVision`
  retries without grounding when the grounded call is refused and returns a
  `grounded` flag; identify labels the source accordingly. Default model
  changed to `gemini-flash-lite-latest` (lite tier = highest free quota;
  alias tracks current stable and avoids v1beta NOT_FOUND traps like
  `gemini-3.8-flash-lite`). Live bundle verified.
- Settings model dropdown bug (`2728f55`): saved Gemini model disappeared
  from the select after leaving the tab because the option list (3 hardcoded
  presets + fetched models) reset on remount and the saved value had no
  matching option. Fix: presets now include `gemini-flash-lite-latest`
  (recommended), fetched models dedupe against presets, and the current
  value is always rendered as a "(saved)" option. Plus a one-time,
  flag-gated migration in `getSettings`: rows still on the exact old default
  `gemini-2.5-flash` (no custom override) move to the new default once; an
  explicit later choice is never overridden. Live bundle verified.

## 2026-12-18

- Full app audit: fixed 10 bugs — shelf-delete Dexie crash + zone/shelf
  tombstones, qty rounding (2 dp), dead imperial setting (now converts),
  Escape closing nested modals, barcode-only identify path, UTC restock
  dates, seed overwriting settings, file-input re-select, shopping-list
  duplicates.
- New receipt feature: scan/upload receipt → AI extraction (or manual
  "Type items") → editable confirm → add to stock or shopping list;
  recent-receipts history with re-add; receipts in Gist sync (no photos) +
  JSON backup; "Receipt scan" row in Settings → AI routing.
- QoL: stock status filter chips + sort (recent/name/expiry), manual
  barcode entry in scanner, Enter-to-save item form, receipt price chips.
- 4 commits (`fix`, `feat(receipt)`, `feat(stock)`, `test`) pushed to
  `main`; live Pages bundle verified.
- User authorized direct pushes to `main` for this workspace — see
  [[Deploy & Live Pushes]].
