# Changelog

Dated log of AI session work, newest first. Append a short entry at the end
of every significant session and commit it.

## 2026-12-30 (latest) — Human-journey testing: 105 checks + UX fixes

Full walkthrough of the app *as a human user* — scripted CDP journey
(`.dsh-debug/journey.mjs`, now **105 checks**) across desktop 1280×900 and
mobile 390×844: first launch, manual add, quick-pick, long names, expiry
filter, search, zone chips, +/− toasts with Undo, shopping add/check/restock/
clear/undo, batch restock, receipt flow, cook ideas, settings (units, sync,
auto-sync toggle, data), plus edge cases (empty name, negative qty, rapid
taps, Escape). 18 screenshots reviewed by eye. **105/105 pass, zero console
exceptions.**

- **Harness fixes (test-side, not app bugs):** per-toast Undo rewinds one
  step, so the *oldest* toast holds the original value; shopping rows are
  plain divs inside zone-grouped cards (selector scoped via the row's own
  text); `restockPurchased()` *deletes* checked rows, so Butter is re-checked
  after restock; settings tabs reset on remount, so the harness re-navigates
  before clicking Metric.
- **App findings → fixes** (`df293a3`):
  - **Zone-default inconsistency:** the item form and receipt flow defaulted
    new entries to `zones[0]` (**Fridge**), while batch restock, every db.js
    migration and the repair paths fall back to `pantry`. Shelf-stable goods
    were landing in the fridge by default. Now pantry-first everywhere; an
    explicit zone still wins.
  - **Mobile shopping add-bar:** the name input was squeezed to ~28% width
    next to qty/unit/zone/+ on phones. It now takes a full row on small
    screens and shares one compact row from `sm` up.
  - **Imperial quantity polish:** `fmtQty` printed raw conversion decimals
    ("25.36 fl oz", "8.45 cup"). Imperial values now round to one decimal
    (two decimals kept below a full unit, so 1 g shows "0.04 oz"), and
    `cup` pluralizes to `cups`. Metric output untouched.
- **Auto-sync behaviour harness** (`.dsh-debug/autosync.mjs`, **12/12**):
  `aead3ce` verified end-to-end against a stubbed api.github.com — launch
  trigger is a no-op without a token; a token without a gist ID never syncs
  (no silent gist fork); the focus trigger runs one full sync
  (GET /user → GET /gists/<id> → PATCH, **never POST**); `lastSyncAt` is
  recorded; no error toast on a good sync; every request carries the stored
  token verbatim; rapid re-triggers are throttled (MIN_GAP 90 s); a real
  reload with the toggle off blocks the launch trigger; re-enabling restores
  syncs; token + gist ID survive every `setSettings` deep-merge write.
- **Verification:** full suite green per the standing rule — wipe **14/14**,
  sync-errors **15/15**, dom/interactions clean, unit pass. Live bundle
  verified: `index-Oi3hF73I.js` (markers `cups` / `sm:flex-1` present;
  `Auto-sync failed` intact; prior bundle no longer served).

## 2026-12-30 — Auto-sync: background household sync

User question: "does it auto sync? or do I have to manually do it every
time." It was 100% manual — the only trigger was the **Sync now** button
(`syncNow` had exactly one call site). A device edited offline never
converged until someone pressed the button on *every* device, which is very
likely why sync "felt broken" even with a perfect token.

- **Feature** (`aead3ce`): new `src/services/sync/autoSync.js` (`useAutoSync`)
  runs the same pull → merge → push in the background:
  - **Triggers:** ~2 s after launch, on `visibilitychange → visible` (phone
    wake / app switch / tab return), and a 15-min sweep while open + visible.
  - **Guards:** only on a fully configured device (token **and** shared gist
    ID — it never auto-creates a gist, which would silently fork the
    household onto a second gist); honors the new `settings.sync.autoSync`
    toggle (default on); one sync at a time; min 90 s between runs; error
    toasts throttled to once per 5 min.
  - **Feedback:** success is silent (refreshes the live "Last synced" label);
    errors toast `Auto-sync failed: …`.
- **Settings UI:** new **Auto-sync** toggle; "Last synced" now reads the live
  settings row so a background sync updates it; setup blurb notes sync is
  automatic after the first manual sync. First device still creates the gist
  once via **Sync now**; other devices paste the same token + Gist ID.
- **Verification:** full suite re-run per the standing rule — sync **15/15**
  (the launch auto-sync is gated off on the harness's empty settings, so the
  mock-GitHub log stays deterministic), wipe **14/14**, dom/interactions
  clean, unit pass. Live bundle verified: `index-CV4EgJMH.js` (markers
  `Auto-sync failed` / `Auto-sync` present; prior token-diagnostic markers
  intact). Devices pick it up on the next PWA reload.

## 2026-12-26 — Token errors: fine-grained pre-flight + 401 fingerprint

User report (both devices, every sync): "Sync failed: GitHub rejected this
token — it is invalid, expired, or revoked." The whole token path was
audited end-to-end (trim → Dexie → settings → Bearer header → every 401
call site) and is provably clean: the app sends exactly what was pasted,
so the 401 was real — but the message could not tell the user *which*
failure they were in. GitHub's token page defaults to **fine-grained**
tokens, which cannot use Gists at all; pasting one looked identical to an
expired classic token, so users regenerated classic tokens in circles.

- **Fix** (`613e389`):
  - `github_pat_` tokens are now rejected **client-side before any network
    call** (`verifyToken` + `syncNow`) with an exact message — fine-grained
    tokens cannot use Gist sync; no more burning API calls on a doomed
    check, no more "invalid token" confusion.
  - Genuine 401s now carry a **wire fingerprint** of what was actually
    sent — prefix + length only, never the body: a classic token starts
    `ghp_` and is 40 chars, so an incomplete paste (GitHub shows a token
    only once, right after generating it) is immediately visible instead
    of looking like a GitHub outage.
- **Verification**: harness extended to **15/15** — scenario 14 proves the
  fine-grained pre-flight fires on both Sync and Check-token with **zero**
  api.github.com calls; scenario 15 proves wire-level integrity: every
  request of a successful sync carries `Bearer <stored token>` verbatim
  (n=2, exact match on /user and the gist write). Full suite re-run per
  the standing rule: dom clean, wipe 14/14, interactions clean, unit pass.
- Live bundle verified: `index-B6Uimgqu.js` (markers `fine-grained GitHub
  token` and `classic token starts` present; previous `index-BVzWR9xt.js`
  replaced; earlier markers `truncatedLegacy`/`.remotes` intact). Devices
  pick it up on the next PWA reload (close/reopen or hard-refresh).

## 2026-12-26 — Shopping list sync: merge both Gist layouts

User report: "my shopping list on my phone is still not syncing to my
computer web browser." Two causes, one user-visible symptom:

1. **Stale bundle on one device.** A device still running the pre-chunking
   bundle picks the *first* Gist file when `pantry-sync.json` is absent,
   JSON.parses a chunk fragment, and sync fails permanently — the PWA keeps
   the old shell until it is closed and reopened (or hard-refreshed).
2. **Mixed-layout Gist bug in the current code.** When a Gist held *both*
   chunk files and a legacy `pantry-sync.json` — what a household with mixed
   app versions looks like, since an older build can only write the single
   file — `readRemoteState` returned early on the chunk path and never read
   the legacy file; the next push then deleted it, silently losing the older
   device's records.

- **Fix** (`48e3edb`): `readRemoteState` now collects *every* readable
  payload (reassembled chunks + the legacy single file) and `syncNow` folds
  them into the local state via a new `mergeStates` helper — per-record
  last-write-wins plus the tombstone union — so no layout is ever dropped.
  The corrupt-content and truncation guards only fire when nothing readable
  exists, so a healthy legacy file sitting next to chunks no longer poisons
  the pull.
- **Verification**: `scripts/verify-sync-errors.mjs` extended to **13/13** —
  scenario 12 proves the user's exact symptom is fixed (shopping rows seeded
  in the `ensureShoppingEntry` shape survive push → wipe → pull → merge →
  apply and come back visible through the same `createdAt` index the
  ShoppingList queries); scenario 13 proves a mixed-layout Gist merges both
  sides and converges to one file, deleting the stale chunks in the same
  PATCH.
- Live bundle verified: `index-BVzWR9xt.js` (hash change + markers
  `truncatedLegacy` and `.remotes` present; previous `index-xNx3AUO5.js`
  now 404). Both devices must reload the PWA (close/reopen or hard-refresh)
  to pick up the new bundle.

## 2026-12-26 — Gist sync fixed for large households (900 KiB truncation)

User report: "the GitHub Gist sync token doesn't save my data and sync it
across my devices as it should be." The token was never the problem — it is
persisted correctly. The root cause, confirmed empirically against the API:
**GitHub truncates any Gist file's `content` at exactly 921,600 bytes.**
`GET /gists/{id}` returns JSON cut mid-string with `truncated: true`; the full
text lives only at `file.raw_url`, which the browser cannot fetch with the
token (CORS preflight rejects Authorization there). Any household whose
payload (items + base64 thumbnails) passed 900 KiB had every device's pull
throw on truncated JSON — cross-device sync failed forever.

- **Fix** (`774a03e`): payloads over 800 KiB are split into numbered chunk
  files (`pantry-sync.000.json`, …), each cut only on code-point boundaries;
  small payloads keep the legacy single-file layout, so older app versions
  and small households are unaffected. Pull reassembles chunks in order;
  push nulls every stale sync file in the same atomic PATCH. A truncated
  legacy Gist is recovered through the anonymous `raw_url` when possible;
  when not, guarded recovery re-pushes this device's data with a warning
  toast. Remote content that exists but cannot be parsed is a hard error —
  the push is refused so no device overwrites data it could not read.
  Merging also tolerates remote states missing `tombstones`.
- **Verification**: extended `scripts/verify-sync-errors.mjs` (headless
  Chrome + mocked GitHub API) — **11/11 scenarios** pass, including a 1.4 MB
  payload chunked into two ≤800 KiB files, chunked pull + merge + stale-chunk
  deletion, truncation recovery via `raw_url`, and the corrupt-content guard.
- Live bundle verified: `index-xNx3AUO5.js` (hash change + markers "The
  household Gist is corrupt" and `pantry-sync.` present).

## 2026-12-20 — Stock tile layout + batch restock reliability

Two user-reported UI fixes, both shipped live:

- **Stock tiles** (`469bd6d`): product names now stay on **one line**
  (ellipsised, full name in the `title` tooltip) instead of wrapping to two
  and shoving the controls around; the qty number with its −/+ stepper sits on
  its **own second line** directly under the name, with zone/price and the
  freshness badge on a third line.
- **Batch restock modal** (`d49e990`): two real bugs. (1) The catalog grid was
  a live query ordered by `lastUsed`, so every tap reshuffled the grid
  mid-session — the tapped tile jumped to the top and neighbours slid under
  the finger, so taps landed on the wrong product. The catalog is now
  snapshotted once when the modal opens (`lastUsed` is still written for
  future sessions). (2) Rapid taps on the same tile raced the read-then-write
  inside `upsertStockRow` and silently dropped taps; writes now chain through
  a promise queue and the tap counter updates synchronously, so N fast taps
  add exactly N.
- Verified: **36/36** `scripts/verify-interactions.mjs` tests pass with zero
  JS exceptions; new race test `.dsh-debug/review/batch-race.mjs` (badge reads
  3 after three instant taps on one tile, grid order frozen, stock delta
  exactly +3) passes 4/4; screenshots in `.dsh-debug/review/shots-now/`.
- Live bundle verified: `index-CihSmBf_.js` (hash change + both markers —
  "Could not restock" present, `line-clamp-2` gone).

## 2026-12-20 — Shopping list add input predicts catalog products

The shopping list's "Add to list…" field got the same smart catalog dropdown
as the pantry add form: typing ranks the catalog with the same `rankCatalog`
matcher (exact → prefix → contains → brand/barcode → close spelling), so
typos like "milnk" surface the right product. Enter picks the highlighted
match into the row (carrying its unit, icon, tint, storage zone and a
`catalogId` link); Enter again adds it to the list as a linked entry.
Escape/blur dismisses the panel, typing re-opens it, and a no-match hint
explains the row will be added as typed. `ensureShoppingEntry` now takes an
optional `tint`, so a linked product keeps its look.

- `c858e98` feat(shopping) — shipped live; bundle `index-cGxX-kjs.js`,
  hash change + 3 code markers verified on the live site.
- Harness: 7 new `shop-pick` tests in `scripts/verify-interactions.mjs`
  (typo tolerance, Esc dismiss, re-open on typing, Enter pick, linked hint,
  catalog-linked row with the product's unit, zero exceptions) — **35/35
  pass**, no JS exceptions.

## 2026-12-19 — Audit fix plan executed in full: 10 commits shipped live

Follow-through on the round-2 audit: every finding that needed a fix is fixed
and pushed to `main` (live bundle `index-CULRh-vb.js`, hash + marker verified).

- **Docs first** (`6db356e`, `3037819`): audit debug prompt + round-2 audit record.
- **P1 — thumb round-trip** (`35f67e5`): Blob → data URL on export/gist upload,
  data URL → Blob on backup import and sync write-back; legacy `{}` poison rows
  revive as `null`; `blobUrl()` guards non-Blobs; new top-level `ErrorBoundary`
  turns future render crashes into a recovery screen instead of a white screen.
- **P2 — security** (`1715b93`): `safeUrl()` http/https allowlist applied at the
  AI/OFF/render/catalog-save boundaries (kills the `javascript:` XSS vector via
  product URLs); backups no longer ship the Gemini/LM Studio keys or Gist token,
  and import refuses to adopt them from old files.
- **Dependency advisories** (`bcf4586`, `66b1570`, `9f6faac`): react-router-dom
  7.18.8, vite 8.4.4 + plugin-react 6.3.1, sharp 0.35.6 → `npm audit` = **0 vulns**.
- **Test drift** (`b68c733`): filter assertions realigned with toggle-style chips.
- **Vault docs** (`6afb4d3`): stale schema version, test counts and audit-runbook
  facts corrected.
- **P3+P4 batch** (`62775dc`): AI fetches now truly abort on timeout
  (`AbortController` replaces the `Promise.race` that left requests running);
  receipt lines get stable `uid()` keys (reorder no longer remounts rows);
  quantities rounded via shared `roundQty()` at every write site; `uid()`
  prefers `crypto.randomUUID()`; the last four `window.confirm` dialogs became
  in-app Modals (demo clear, full wipe, catalog merge with duplicate count) and
  catalog delete is undoable via a snapshotted row; name guards in Inventory
  search/sort; AI vision/receipt unit lists derive from `UNIT_IDS` (single
  source of truth); dead exports made internal (`convertQty`, `stockSummary`,
  `localIdeas`); `.dsh-debug/` ignored. `verify-wipe.mjs` updated for the
  Modal flow (now 14 checks).

The audit's "dead `/cook` route" finding verified as a non-issue on direct
inspection: the route never existed, nav "Cook" correctly links to `/assistant`,
and `Architecture.md` already documents this.

Harness at ship time: build ✓; verify-interactions 28/28 ✓; verify-dom 6/6
routes, zero console/exceptions ✓; verify-wipe 14/14 ✓; verify-sync-errors 6/6 ✓;
unit-shopping-repair ✓; live bundle hash + marker strings verified.

## 2026-12-19 — Full debug audit (round 2): P1 found — photo thumbs don't survive backup/sync

Read-only audit per `vault/Audit Debug Prompt.md`: fresh build, all five harness
scripts, live deploy bundle, CI history, LAN server, `npm audit`, plus two
parallel static audits of `src/` and `vault/`. **No source changes and no
commits this session** (audit protocol forbids them); the only file touched is
this changelog. Committing this entry is left to the user, because the
standing ship-live rule conflicts with the audit's read-only constraint.

Headline finding (P1, reported not fixed):

- **Blob thumbnails survive IndexedDB but not JSON.** `makeThumb()` stores a
  Blob (`src/services/image.js:76-83`). `buildExport`/`downloadBackup` and the
  Gist `gatherLocal`/`syncNow` path all `JSON.stringify` those rows, so every
  thumb leaves as `"thumb": {}` (`src/services/sync/backup.js:16-27`,
  `src/services/sync/gist.js:254,278`) — and `syncNow` writes the
  round-tripped rows straight back into the local DB
  (`gist.js:295-310`). `Items.jsx:42-43` / `ItemForm.jsx:90-91` then call
  `URL.createObjectURL({})`, which throws; there is no error boundary anywhere
  in `src/`, so the whole app white-screens. A device that edits such a row
  syncs `{}` back and overwrites healthy devices' photos (last-write-wins,
  `gist.js:148-150`). Receipt photos are safe (data-URL strings). Proposed
  fix, pending authorization: `instanceof Blob` guard in `blobUrl` + top-level
  error boundary; export Blob→dataURL / import dataURL→Blob; v6 migration
  nulling non-Blob thumbs.

Harness status: `verify-interactions` is **27/28, exit 1** — a stale test, not
an app regression: `scripts/verify-interactions.mjs:235` clicks a status chip
labelled exactly "All", which `ef410e4` removed (chips are toggle-style now;
the zone chip renders "All (21)"). The UI-review round that shipped `ef410e4`
verified with `.dsh-debug/review/` scripts only and never re-ran the full
suite — a process gap worth closing. Everything else green: build ✓,
verify-dom 6/6 routes ✓, verify-wipe 13/13 ✓, verify-sync-errors 6/6 ✓,
unit-shopping-repair ✓, live bundle fresh (`index-2LgpatVS.js`, all recent
markers present), CI green, LAN server current.

Also reported (full detail in the session report): dead `/cook` route (the
catch-all silently renders Inventory; nav "Cook" actually links `/assistant`);
unvalidated AI `url` rendered as `href` (javascript: XSS vector,
`identify.js:111` → `SnapFlow.jsx:358`); four leftover `window.confirm`
dialogs (CatalogPage/SettingsPage) amid the toast-undo pattern; backup export
ships secrets (Gemini key, Gist token) while import strips them; nameless-item
crash in Inventory search/sort (`Inventory.jsx:71,75`); non-aborting fetch
timeouts; duplicated unit list; stale vault docs (`Architecture.md` claims
schema v3 — code is v5 — and a removed view toggle that `f90e524` restored;
`Verification.md` says "17 interaction tests" — the suite has 28);
react-router high advisory (client-only HashRouter, low real exposure). One
subagent finding was refuted on direct verification: catalog delete *is*
tombstoned (`CatalogPage.jsx:87`).

## 2026-12-19 — UI review round 2: 11 approved polish items shipped

Headless-Chrome review session (puppeteer-core scripts in `.dsh-debug/review/`,
never the user's Edge). All 11 suggestions implemented, verified in-browser
against a fresh profile (11/11 + list-date checks pass), shipped as 13
Conventional Commits (`76ac989..c77fabe`), live bundle confirmed via the
"Clear purchased" grep in the deployed JS.

- **Undoable deletes everywhere** (`189776b`, `7a3d561`) —
  item cards/rows, shopping rows and receipt deletes no longer use
  `window.confirm`; each shows a toast with **Undo** that restores the row
  (`undoDeleteItem` in `services/inventory.js`, receipt snapshot in
  `ShoppingList.jsx`).
- **Pack-size demo quantities** (`76ac989`) — seed stock uses real pack sizes
  (2 L cartons, 500 g packs…) so steppers and units read sensibly.
- **Batch restock merges into existing rows** (`5637a9f`, `fb85616`) —
  `upsertStockRow` adds to the matching product instead of creating a second
  card; toast reports "X → now N <unit>" and the tile shows a merged badge.
- **Unit-aware +/- steppers** (`f7c20d2`) — ±50 g / ±100 mL style increments
  via `STEP_BY_UNIT` instead of ±1 on every unit.
- **Far-future freshness badges hidden** (`2b71a5d`) — no green "fresh"
  badge on items expiring in years.
- **Two-line product names on tiles** (`06d2709`) — `line-clamp-2` so long
  names don't truncate to one clipped line.
- **Shopping nav pending badge + clear-purchased** (`bcbb849`, `7a3d561`) —
  nav shows the pending count; the list gets a "Clear purchased" button
  (undoable, same toast pattern).
- **Short due dates in list rows** (`0e21798`) — `fmtDateShort` ("due 29
  Dec", full year only when different) replaces ISO dates.
- **Tidier inventory filter bar** (`ef410e4`) — search/sort/zone controls
  consolidated on one wrapping row.
- **Settings toasts replace alerts** (`63bad8f`) — export/import/reset
  feedback uses the toast system.
- **Snap & Identify only when adding** (`c77fabe`) — the edit sheet no
  longer offers camera identify (it overwrites fields mid-edit).

## 2026-12-19 — Full debug audit: scanner camera leak + danger-zone wipe now really wipes

Debug-audit session. Two real bugs found and fixed; the rest of the harness
suite was already green and stays green.

- **Barcode scanner camera leak** (commit `5b076b4`) — `scanner.start()` is
  async: closing the modal while it was pending ran the cleanup `stop()`
  before start resolved, and the success callback then left the camera
  stream live with no UI on screen (camera light on). The callback now
  checks the `cancelled` flag, and `stop()` runs again once start resolves
  if the modal is already gone.
- **Danger-zone wipe was a no-op in disguise** (commit `b1356ce`) —
  `await indexedDB.deleteDatabase(...)` resolved immediately (IDBRequest is
  event-based, not a promise), so the success toast lied, a Dexie connection
  in another tab silently blocked the delete, and first-run seeding loaded
  the demo pantry straight back — "delete everything" looked like it did
  nothing. `wipeAll` now sets an out-of-band `pantry:wiped` localStorage
  marker that `seedIfEmpty()` honours (reloaded app stays empty), closes
  this page's Dexie connection first, and wraps the delete in a promise:
  `onsuccess` → "All data deleted" toast; `onblocked` → "Wipe queued —
  close your other Pantry tabs…" toast; `onerror` → real error toast.
- **New harness** `scripts/verify-wipe.mjs` (commit `8cee939`, **13/13
  pass**): single-tab wipe (toast, marker, empty DB after reload, no re-seed,
  no seeded products in the UI) plus the blocked-delete path — a second tab
  holding a raw PantryDB connection forces `onblocked`, the marker survives,
  and closing that tab lets the queued delete complete with an empty app.

Debugging notes for future sessions: Dexie 4 **releases IDB connections when
idle**, so an idle second tab does *not* block a delete (it succeeds in ~2ms)
— the blocked path only triggers while a window genuinely holds the DB
(mid-sync write, import, older app version); the harness simulates that with
a raw held connection. Also: PantryDB's native IDB version **50 is normal** —
Dexie 4 maps the declared version ×10 (`Math.round(db.verno * 10)`), so
schema v5 = native 50.

Shipped live as `index-D5X61OVi.js` (markers `pantry:wiped` + "Wipe queued"
confirmed in the served bundle). Regression: `unit-shopping-repair` all
pass, `verify-dom` clean, `verify-interactions` 28/28, `verify-sync-errors`
6/6.

## 2026-12-19 — Gist sync works with any number of devices (was labelled "2 devices")

User asked whether the household Gist sync could be "upped to 3 devices". It
already could — there is no device cap in the code. The merge
(`mergeCollections` in `gist.js`) is per-record last-write-wins with deletion
tombstones against a single shared private gist, so every device holding the
same token + Gist ID syncs to it and it scales to any count. The "(free,
2 devices)" header label and the "device A / device B" setup text were just
copy written for a two-person household.

Copy-only change (no logic touched), shipped live as `index-B1sI1G8F.js`
(commit `011df56`): header now reads "(free, any number of devices)", the
Gist ID hint says "paste here on each additional device", and the setup
instructions say "every additional device — 3rd, 4th, as many as you like".

Caveats worth knowing (pre-existing, unrelated to device count): receipt
photos stay local-only and don't sync; and if two devices push at the same
moment the later push wins for conflicting records (inherent to LWW — rare
with manual sync).

## 2026-12-19 — Gist sync 404 fixed: real guidance for bad GitHub tokens

Reported bug — "Sync failed: GitHub 404: Not Found" with no idea what to
do. Root cause: GitHub answers every gist endpoint with **404** (not 403)
when the token is fine-grained or a classic PAT missing the `gist` scope,
and the app surfaced that raw error. Fixed and verified live as
`index-BeJzB1U_.js` (fix commit `8685eeb`, tests `e8225cc`).

- **Token pre-check** — `syncNow` verifies the token with `GET /user`
  before any gist call; 401/403 now say "GitHub rejected this token — it
  is invalid, expired, or revoked…" instead of a bare status.
- **The 404 itself** — a refused gist create (403/404) now explains:
  "This token cannot use Gists" plus the exact fix (create a **classic**
  token, tick the `gist` box only; fine-grained tokens do not support
  Gists).
- **No silent gist recreation** — when a saved Gist ID 404s on pull
  (deleted, other account, mistyped), sync now fails loudly with
  "GitHub cannot see Gist …" instead of quietly creating a *different*
  gist and diverging the household.
- **Input hygiene** — token and Gist ID are trimmed; a full gist URL
  pasted into the ID field is accepted.
- **New "Check token" button** — verifies the token independently of
  syncing, showing the account name on success.
- **Instructions updated** — the setup panel now warns up front that
  fine-grained tokens do not support Gist sync.

New harness `scripts/verify-sync-errors.mjs` (CDP + a pre-document fetch
stub mocking `api.github.com`; **6/6 pass**): invalid-token rejection,
the scope-less-404 guidance, happy-path sync + gist-ID persistence, no
silent recreation on a stale ID, the Check-token button, and the
instructions warning. Regression: `unit-shopping-repair` 9/9, `verify-dom`
clean, `verify-interactions` 28/28.

## 2026-12-19 — Settings "stuck loading" fixed: sync timeout, spinner guards, blocked-DB notice

Reported bug — after entering a GitHub token the Settings page stayed on
loading, alongside the API LLM page — traced to three stacked issues, all
fixed and verified live as `index-zrOw5xY_.js` (fix commit `112fe8c`;
household-seed loader `4f41eee` rode along). Note: CI builds with Node 20,
local with Node 22, so the CI bundle hash differs from a local build —
verify the live bundle by grepping it for fix markers, not by hash match.

- **Sync hang (primary)** — `gh()` in `gist.js` had no deadline: a
  blackholed connection (firewall, captive portal, stalled proxy) left
  `doSync`'s busy flag set forever, button stuck on "Syncing (push)…".
  Now an AbortController kills the whole request after 25s and the error
  surfaces ("GitHub did not respond within 25s…").
- **Test-button spinners** — `runTestLm`/`runTestGm` in SettingsPage had
  no try/catch/finally; any throw would strand the spinner forever. Both
  now always clear it and show the error result.
- **Blocked-DB silence** — nothing handled a `blocked` Dexie open (an
  older tab holding PantryDB v4 while this page upgrades to v5), so every
  page sat on "Loading…" with no clue. `main.jsx` now shows a persistent
  notice with a Reload button (plus a 15s watchdog for when the `blocked`
  event doesn't fire) and hides it automatically if the open succeeds.

New repro harness `scripts/repro-settings.mjs` (CDP, **7/7 pass**):
Settings renders, a hung sync recovers in ~26s with an error toast, both
test spinners settle, the blocked-DB notice appears when a synthetic older
schema holds the DB, and the app recovers (notice clears) when the blocker
closes. Regression: `verify-dom` clean on all six routes (no console
errors/exceptions), `verify-interactions` **28/28**.

Also ships the household-seed loader (`4f41eee`): `src/data/household-
seed.json` takes precedence over demo data on first launch, so a build can
ship with the household's real pantry baked in. It currently ships an
empty placeholder that falls through to the demo data until real rows are
added; the loader reuses `sanitizeZoneState` + `repairShoppingNames`.

## 2026-12-19 — Full bug audit: eight fixes across UI, data & sync

Four-way parallel audit of the whole codebase (UI components, data/services,
pages/flows, config/deploy/SW). Config & deploy came back clean end-to-end.
Eight confirmed bugs found and fixed; verified with `npm run build`, DOM
render of all six routes (zero console errors/exceptions), and the CDP
interaction suite — now 28 tests (the corrupt-shopping-row session added 4),
all green. Shipped live as `index-kJXdG0Ev.js` (commits 78f020b…86139c1).

- **Catalog data loss (High)** — `catalog.id` is the primary key (not
  auto-increment), so every manual "New" product saved with `id: ''` and
  silently overwrote the previous one. `CatalogEditor.save()` now assigns
  `uid()` when the record has no id.
- **Unguarded DB writes (High)** — delete in Items.jsx (card + row) and the
  ConsumePresets buttons ("Used half" / "Finished") awaited writes with no
  try/catch or busy guard; ItemForm save/remove had the same gap. All now
  toast on failure (`Could not delete/update/save: …`) and keep the form
  open with the user's input on error.
- **Nested-modal scroll lock (High mechanism)** — Modal.jsx reset
  `body.overflow` unconditionally on unmount, so closing IconPicker inside
  ItemForm released the lock while the form was still open. Now ref-counted
  against the modal stack.
- **Icon matcher substring bug (Medium)** — `matchIcon` used raw
  `text.includes(kw)`: "kale" matched keyword "ale" (beer icon), "hamburger
  buns" matched "ham". Now word-boundary anchored with plural suffixes
  (s/es and consonant-y → -ies, so "strawberries" → strawberry). Added
  keywords: chilli flakes, peppercorn(s), snap peas, full cream milk.
- **Batch restock race (Low)** — Inventory.jsx read the per-item tap count
  from React state before awaiting two DB writes; rapid taps both saw 0 and
  the badge / "Done (N)" total undercounted. Now a synchronous ref mirror
  updated right after each write.
- **SettingsPage (Low)** — `doImport`'s finally block dereferenced
  `fileRef.current` (null if the user navigated away mid-import); `doSync`
  wrote back the `sync` object captured at call start, clobbering token/gist
  edits saved during the sync. Null guard + re-read persisted settings.
- **Seed comments** — fixed six mojibake em-dashes (cosmetic).

Known non-bugs documented, not fixed: Toast timer handle not cleared on
manual dismiss (ids monotonic, dismiss idempotent — no functional impact);
out-of-order Undo toasts restoring stale quantities (design tradeoff);
US customary fl oz/cups in an AU-locale app (product decision); no eggplant/
raspberry icons (data gap → box fallback).

## 2026-12-19 — Fix: shopping-list adds silently failing (corrupt rows)

User-reported: pressing **Add** on the shopping list did nothing — no row, no
toast. Root cause: a `shopping` row whose `name` was missing or non-string
(arrived verbatim via Gist sync / backup import) made
`ensureShoppingEntry()`'s name-dedupe filter throw
`TypeError: … undefined (reading 'toLowerCase')`; `add()` had no error
handling, so every add failed silently. The same landmine sat in the
suggested-chips filter (page-render crash risk), and `restockPurchased()`
copied corrupt names verbatim into `items`.

- `src/db/shoppingRepair.js` (new): pure helper — trims/validates names in
  place, stringifies numeric names, recovers a name via `catalogId` lookup,
  else an `'Item'` placeholder. Never deletes rows, so sync can't lose a
  valid same-id row on another device.
- `db.js` **v5 migration** heals existing nameless rows on disk.
- `gist.js` / `backup.js` repair incoming rows before they land.
- `inventory.js`: null-safe dedupe (reuses `norm()`), placeholder names, and
  legacy rows healed before `restockPurchased()` copies them into items.
- `ShoppingList.jsx`: String-guarded suggested filter; `add()` /
  `addSuggested()` surface errors via toast (`Could not add "…": …`).
- Tests: 9/9 unit (`scripts/unit-shopping-repair.mjs`, new) + 4 CDP
  interaction tests (renders with corrupt row present; add succeeds; row +
  toast visible; zero exceptions) — suite now 28, all green. Original repro
  (plant nameless row, add "Real Jam") re-verified against the production
  bundle: previously silent TypeError, now adds cleanly. Shipped in deploy
  `index-kJXdG0Ev.js` (commit deb3e82; fix string confirmed in live bundle).

## 2026-12-19 — Clear pantry & shopping list (with warning)

New destructive action in Settings → Data: **"Clear pantry & shopping list"**
wipes every stock item and every shopping-list entry in one transaction.
Pressing the button always shows a warning modal first — it states the exact
counts ("All N stock items and M shopping-list entries…"), notes that catalog,
zones, receipts and settings are kept, suggests a JSON backup, and requires an
explicit "Yes, clear N entries" click. Cancel / backdrop / Escape dismiss safely.

- `clearPantryAndShopping()` in `src/services/inventory.js`: clears
  `items` + `shopping` in one Dexie transaction and tombstones every removed
  row, so Gist sync propagates the clear instead of resurrecting rows on
  other devices (same pattern as `clearDemoData`).
- Data tab shows live counts and disables the button when both collections
  are empty; toast reports what was removed.
- 5 new CDP interaction tests (warning shown, Cancel keeps data, confirm
  empties both stores, catalog kept + tombstones written, button disables).
  Suite now 24 tests, all green. Shipped live as `index-DWf9r4nQ.js`
  (commit 8cd20cc).

## 2026-12-19 — Three-zone invariant enforced against sync/restore

User's device still showed five zone chips: "Spice & Sauce Rack" and
"Counter / Fruit Bowl" had been **resurrected after the v3 migration deleted
them** — Gist sync merges remote-only zone ids with no local tombstone
straight through, and backup restore re-added whatever the file held.

- **v4 migration** (`db.js`): on every device, delete zone rows outside
  fridge/freezer/pantry, repoint items/shopping/catalog to pantry, tombstone
  the removed ids. Fixes devices that already carried the leftovers.
- **`sanitizeZoneState()`** (new shared helper): forces a sync/import payload's
  zones to the three defaults and writes tombstones for dropped ids.
- **Gist sync** (`gist.js`) sanitizes the merged payload before applying and
  pushing; **backup import** (`backup.js`) sanitizes the file before writing.
  Deletions now propagate to other devices — even ones still on an old bundle,
  since their merge honours tombstones on the next pull.
- **Verification**: `npm run build` green; pushed to `main`, live bundle
  confirmed to contain the v4 migration.

## 2026-12-19 — Provider fallbacks are no longer silent

User report: "Recipe & meal assistant" was set to **Local LLM** in
Settings → Smart routing & fallback, but the Cook page still showed
"3 ideas · Gemini AI". Root cause: when the local provider failed — a phone
can't reach `127.0.0.1`, an HTTPS page (GitHub Pages) blocks `http://`
servers (mixed content), or no model is selected in that browser —
`callText`/`callVision` fell back to the other provider without telling the
user anything.

- `providers.js`: `callText`/`callVision` now track failed providers and
  return `fellBackFrom` + `fellBackError` alongside a successful answer.
  New exports `providerName(id)` and `fallbackHint(err)` turn the classic
  failures (base URL unreachable from this device, mixed content, missing
  model) into actionable advice.
- `recipes.js` / `receipts.js` / `identify.js`: pass the fallback fields
  through to their callers.
- **Toasts** on Cook, receipt scan, and Snap & Identify now say e.g.
  "Local LLM failed — Gemini answered instead. <hint>".
- **Settings** (Local LLM section) gained two proactive warnings: a
  non-localhost page origin still pointing at a `127.0.0.1` base URL, and
  routing set to Local LLM while a model is still unselected.
- **Verification**: `npm run build` green; 19/19 interaction tests; DOM
  verification clean (no console errors or exceptions).

## 2026-12-19 — Categories simplified to storage zones only

Per the user's request, the food-type category taxonomy (produce, dairy,
eggs, meat, seafood, staples, sauces, spices, noodles, snacks, baking,
beverages, frozen, household) is gone — the app now organizes only by
storage zone: **Fridge, Freezer, Pantry**.

- `icons.jsx`: removed `CATEGORIES`, `categoryById`, `AISLE_BY_CATEGORY`.
- **Catalog**: category filter chips → zone chips; category badges removed;
  editor's Category select removed (Default zone select kept).
- **Shopping list**: aisle grouping → zone grouping.
- **Snap & Identify**: category badge removed; AI prompt no longer asks for
  or returns `category`; Open Food Facts lookup no longer maps
  `categories_tags`.
- **Icon picker**: category chips removed (search remains).
- `iconMatcher.js`: `suggestCategory` / `categoryBadge` removed; seed no
  longer writes `category`.
- **Legacy compat**: existing `category` values on old rows are preserved
  (re-saves and edits don't wipe them) and still feed the icon auto-matcher
  bonus; they are not displayed or edited anywhere.
- **Verification**: `npm run build` green; pushed to `main`, live bundle
  confirmed to no longer contain the category list.

## 2026-12-18 — Brilliance/Radiance local LLM + LAN server for phone use

The app's local-LLM provider was rebranded from LM Studio to the user's
**Brilliance (Radiance)** server, and a zero-dependency **LAN server** now
lets the phone use the PC's LLM over Wi-Fi. See [[Local LLM & LAN]].

- **Defaults + migration** (`src/db/db.js`): local-LLM base URL defaults to
  `http://127.0.0.1:8000/v1`; a one-time migration moves rows still on the
  old `localhost:1234` LM Studio default to the new endpoint (explicit later
  choices are never overridden).
- **Rebrand** (`providers.js`, `identify.js`, `SettingsPage.jsx`,
  `AssistantPage.jsx`, `ReceiptFlow.jsx`): all "LM Studio" labels → "Local
  LLM (Brilliance / Radiance)"; better error when a reasoning model returns
  only `reasoning_content` and no `content`.
- **Settings UX**: "Use this page's address (/v1)" button when the app is
  served from a LAN origin, so the phone can point itself at the proxy.
- **LAN server** (`scripts/lan-server.mjs`, `npm run lan`): static `dist/`
  + SPA fallback on `0.0.0.0:8080`, `/v1/*` reverse-proxied to
  `http://127.0.0.1:8000` (same origin → no CORS, no mixed content),
  `/healthz`, clear 502 when Radiance is down. Starts hidden at logon via
  `scripts/lan-server-start.vbs` + a Startup-folder shortcut (created; no
  admin needed). The existing firewall rule for
  `pi-node\current\node.exe` (TCP any port, Private+Public) already covers
  port 8080 — verified, no new rule required.
- **Verification**: `npm run build` green; `verify-interactions.mjs`
  **19/19 PASS**; `verify-dom.mjs` clean on the LAN-served app
  (`http://localhost:8080/`, no console errors/exceptions); proxy tested
  end-to-end (`/v1/models` lists `qwen4-35b-a3b`; a chat completion
  returned through the proxy).

## 2026-12-18 — Add-item quick-pick: ranked fuzzy matching + keyboard selection (4f89d15, 75447d1)

The add-item form's quick-pick only matched substrings, so a typo found
nothing. New `src/utils/quickPick.js` ranks every catalog product by match
quality — exact → prefix → contains → brand/barcode → close spelling
(Levenshtein; queries ≥5 chars tolerate 2 edits, shorter ones 1; multi-word
queries match word-by-word, so "milnk" finds Full Cream Milk 2L and "chiken
breast" finds Chicken Breast Fillets, while "pan" still doesn't reach
"pasta"). The top match is preselected and highlighted: ↑/↓ move the
highlight (wrapping), Enter picks it, mouse hover syncs it. A 2+ char query
with no match now shows a hint that the item will be saved as new.
Interaction suite extended with two checks (typo finds Milk; Enter picks the
highlighted row) — **19/19 green, zero console exceptions**.

## 2026-12-18 — Full debug audit: 16 fixes shipped live

Deep audit of the whole app (services, sync, PWA, pages), triaged into
critical/major/minor, every actionable finding fixed and shipped. 16 commits
(`e0c1a37` → `1bbc10f`), one per logical change:

- **PWA/service worker** (`9da6779`): versioned the shell cache
  (`pantry-shell-v3`) and added a `pruneStaleAssets` step that deletes cached
  asset chunks no longer referenced by the new shell — old caches could serve
  dead chunks after a deploy. Navigation fallback now stale-while-revalidate.
- **Gist sync** (3 fixes): receipt photos captured between syncs are no longer
  lost when the sync transaction clears the receipts table (`0852152` —
  snapshot photos before clearing, re-attach by id); gist updates use PATCH,
  the documented GitHub verb, instead of POST (`5780a68`); tombstones are
  pruned to the 30-day cutoff before push so the gist stays bounded
  (`8a7edc7`).
- **Sync correctness** (`5e03fe4`): checking/unchecking a shopping item now
  stamps `updatedAt`, so a concurrent merge keeps the newest checked state
  instead of silently reverting it.
- **Seed/clear-demo-data** (`d2d2e72`): `seedIfEmpty` gates on the persisted
  `seeded` flag; clearing demo data tombstones the rows and sets `seeded`, so
  demo data never resurrects on next launch.
- **Catalog** (`b8f5723`, `5d51d54`): merging same-barcode duplicates now
  writes tombstones for the deleted rows (sync can't resurrect them);
  re-scanning a barcode keeps the product photo already on the row instead of
  overwriting it with null.
- **Open Food Facts** (`b936c06`): name search migrated from the legacy
  `cgi/search.pl` (503s for anonymous clients — search silently returned
  nothing) to `api/v2/search`, which works anonymously and honours page size.
  Verified live. Barcode lookup already used v2.
- **Images** (`f8561dc`, `79757cd`): canvas is white-filled before JPEG encode
  (transparent PNGs were encoding with a black background, corrupting AI
  vision input and thumbs); SnapFlow now revokes replaced thumbnail object
  URLs instead of leaking one per re-identify.
- **Backup import** (`ef1c714`): sync credentials (`sync.gistId/token`) are
  stripped from imported backup files — an old export can no longer re-point
  the device at a stale gist.
- **AI assistant** (`fba1894`, `1bbc10f`): offline idea matching is
  whole-word now ('egg' no longer matches "Eggplant", 'pea' no longer matches
  "Peanut Butter"); the page loads saved dietary/time preferences before
  rendering (the useState initializers ran before async settings arrived,
  showing empty prefs and overwriting them on Generate).
- **Scanner** (`79ffad2`): barcode error overlay anchored to the camera
  container. **Test** (`32240f4`): stale interaction assertion updated for
  the Australian seed data.
- Verification: `npm run build` green; `verify-interactions.mjs` **17/17
  PASS**; `verify-dom.mjs` clean on every route (no console errors, no
  exceptions); pushed to `main`; live bundle verified
  (`index-6ScCs_OS.js`, contains the new `page_size=` marker).

## 2026-12-18 — View toggle restored + Australian localisation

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
