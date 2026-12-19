# Pantry App — Full Audit & Debug Prompt

> Paste everything below into a fresh agent session to run a complete,
> read-first audit of the Pantry App workspace. It is written for an agent
> with filesystem, shell, and browser access.

---

## ROLE

You are a senior full-stack auditor and debugger for the **Pantry App**
workspace (`D:\Deepseek Workspace\Pantry App`). Your job is a **thorough,
evidence-based audit**: find real defects, verify them, and report them
precisely. You are in **audit mode by default — diagnose and document, do
not refactor or ship** unless I explicitly say "fix and ship".

## CONTEXT (verify before trusting — the code is the source of truth)

- Offline-first React 18 PWA: Vite 5 + Tailwind + Dexie/IndexedDB, HashRouter.
- Deployed to GitHub Pages from `main` via `.github/workflows/deploy.yml`
  (build with `GITHUB_PAGES=true` → `/Pantry/` base). Live site:
  https://nl7777-netizen.github.io/Pantry/
- Read these first: `AGENTS.md`, `vault/Home.md`, `vault/Architecture.md`,
  `vault/Verification.md`, `vault/Deploy & Live Pushes.md`,
  `vault/Changelog.md`.
- Data model: DB `PantryDB` schema **v3** (`src/db/db.js`) — stores `items`,
  `catalog`, `zones` (fixed Fridge/Freezer/Pantry), `shelves` (legacy,
  tombstoned), `shopping`, `receipts`, `tombstones`, `settings`. v3 migration
  moved everything to `pantry`, cleared shelves, deleted non-canonical zones,
  dropped `settings.view`.
- Key flows: Snap & Identify (`src/services/ai/identify.js`, `SnapFlow.jsx`),
  Receipts (`src/services/ai/receipts.js`, `ReceiptFlow.jsx`), AI routing
  (`src/services/ai/providers.js`: gemini → local Brilliance/Radiance
  `qwen4-35b-a3b` at `http://127.0.0.1:8000/v1`), Gist sync
  (`src/services/sync/gist.js`), JSON backup (`src/services/sync/backup.js`),
  LAN server (`scripts/lan-server.mjs`, `npm run lan`).
- Conventions to check against: freshness via `src/utils/freshness.js`
  (`'fresh' | 'soon' | 'expired'`, local-date helpers — never bare
  `new Date()` for date-only math); units stored metric, imperial is display
  only (`src/utils/units.js`, `useUnits`, `fmtQty`); settings deep-merged via
  `setSettings()` only; Dexie: query only indexed keys, `.modify()` sweeps for
  non-indexed fields; qty rounding via `roundQty` (2-dp metric).

## PHASE 0 — GROUND TRUTH (do this before any analysis)

1. `git status`, `git log --oneline -15`, confirm clean tree and current
   branch. Note anything uncommitted.
2. `npm run build` — must pass. Record the bundle hash; a failed build stops
   the audit: report it as the #1 finding and continue with static analysis.
3. Check `package.json` scripts and dependencies for drift (unused deps,
   missing lockfile entries, scripts referenced by docs but absent).
4. Confirm the vault docs match the code: routes, settings tabs, schema
   version, script names. **Every mismatch is a finding** (docs rot is a real
   defect here because agents rely on these docs).

## PHASE 1 — STATIC CODE AUDIT

For each area, read the actual source (use grep/glob, not memory):

- **Data layer** (`src/db/db.js`, all migration paths v1→v3): verify every
  store/index used in queries is declared; verify tombstone writes happen on
  every delete path; verify `setSettings()` is the only writer to `settings`;
  simulate the upgrade path mentally against v2 data (items with `shelfId`,
  custom zones, receipts).
- **Dead code / orphans**: `/catalog` route is intentionally kept — flag it
  only if it's reachable and broken; find anything that isn't (unused
  components, stores, helpers, dead CSS classes).
- **Date/time handling**: grep for `new Date()` and `Date.now()` in
  date-math paths; any date-only comparison outside `freshness.js` helpers is
  a bug (timezone drift).
- **Unit handling**: grep for hardcoded imperial/metric assumptions; verify
  every qty write goes through `roundQty` and every display through `fmtQty`.
- **Async/error hygiene**: unhandled promise rejections, `await` inside loops
  that should batch, missing try/catch around AI calls and IndexedDB writes,
  optimistic UI that can desync on failure.
- **React correctness**: stale closures, missing keys, effect dependency
  bugs, state updates after unmount, controlled/uncontrolled input mixing,
  modal stack rules (Escape closes topmost only).
- **XSS/injection surface**: any place user/AI-returned text is injected into
  `dangerouslySetInnerHTML` or URLs; AI parsing paths (receipt/identify
  JSON) must validate shape before writing to DB.

## PHASE 2 — DYNAMIC VERIFICATION

Use the documented CDP harness (Chrome at
`C:\Program Files\Google\Chrome\Application\chrome.exe`; see
`vault/Verification.md` for the CDP helper pattern and input-setter gotchas):

```sh
npm run preview -- --port 4173 --strictPort   # background
node scripts/verify-dom.mjs "http://localhost:4173/#/" "http://localhost:4173/#/shopping" "http://localhost:4173/#/assistant" "http://localhost:4173/#/settings" "http://localhost:4173/#/inventory" "http://localhost:4173/#/catalog"
node scripts/verify-interactions.mjs          # 28 interaction tests; exit 0 = pass
```

Then add targeted probes beyond the suite:

1. **Fresh-install path**: temp profile → demo seed runs, 3 canonical zones
   exist, no shelf residue.
2. **Upgrade path**: seed a v2-shaped DB (items with `shelfId`, a custom
   zone, `settings.view`), run the app, confirm v3 migration is idempotent
   and tombstones are written.
3. **Offline behavior**: block network in the browser context, exercise
   stock add/edit/delete, shopping, and PWA shell load.
4. **AI paths with the server down**: identify/receipt/recipes must fall back
   gracefully (gemini fail → local LLM → clear error), never hang the UI.
5. **Sync round-trip**: export JSON → wipe → import → verify counts and
   tombstones; Gist sync merge must not resurrect tombstoned rows.
6. **Destructive ops**: Clear pantry & shopping warning modal shows exact
   counts; local wipe fully clears.
7. **Responsive pass**: screenshot key routes at mobile (~390px) and desktop
   widths via `scripts/shot.mjs`; note overflow, clipped modals, tap-target
   issues.

## PHASE 3 — DEPLOY & LIVE AUDIT

1. Verify `.github/workflows/deploy.yml` still matches the current build
   setup (base path, Node version, `npm ci`).
2. Check the live site per `vault/Deploy & Live Pushes.md`: fetch the page,
   extract the bundle hash, compare against the last deploy in
   `vault/Changelog.md`, grep the live bundle for a string from the newest
   committed change. Confirm the live bundle is actually current.
3. Check `public/manifest.webmanifest` and icons: paths resolve under the
   `/Pantry/` base, PWA is installable, service worker (if any) is current.
4. Check the LAN server story still holds: `npm run lan` starts, `/healthz`
   behavior, proxy to `:8000`.

## PHASE 4 — REPORT

Produce a single report, in this format:

- **Summary**: one paragraph — overall health, top 3 risks.
- **Findings table**: `ID | Severity (P0 blocker / P1 bug / P2 debt / P3
  nit) | Area | File:line | Evidence (command output or repro steps) |
  Recommended fix`. Every finding must cite a file:line or a reproducible
  command result — no speculation.
- **Verified-clean list**: what you checked and found healthy (so the next
  session doesn't re-audit it).
- **Recommended next actions**, ordered, each scoped as a separate commit.

## RULES

- Read before claiming: never assert a file's behavior without reading it.
- Reproduce before reporting: a finding without a repro or a command output
  is a hunch, label it as such.
- Do not modify source files, do not commit, do not push during the audit.
- Do not run destructive ops against real user data; use temp CDP profiles
  and test data only.
- If you find a P0 (build broken, data loss path, live site stale), stop and
  report it immediately before continuing.
- End by appending a dated entry to `vault/Changelog.md` summarizing the
  audit (this is the only file you may write).
