# Verification

All scripts drive headless Chrome over CDP (fresh temp profile per run, so
the demo seed runs). Chrome:
`C:\Program Files\Google\Chrome\Application\chrome.exe`.

| Script | CDP port | What it does |
|---|---|---|
| `scripts/verify-dom.mjs <urls…>` | 9222 | Renders routes, reports console errors/exceptions |
| `scripts/verify-interactions.mjs` | 9223 | 28 interaction tests: receipt flow, 3-zone assertions, nested-modal Escape, barcode-only identify, zone/status filters, imperial display, quick-pick typos, clear-data flow, shopping resilience to corrupt rows |
| `scripts/verify-wipe.mjs` | 9230 | 14 checks: full local wipe, re-seed, multi-tab delete guard |
| `scripts/verify-sync-errors.mjs` | 9247 | 15 checks: Gist error paths (bad/fine-grained token, missing/stale gist id, chunking + truncation recovery, mixed-layout merge, wire-level auth integrity) against a mock GitHub |
| `scripts/unit-shopping-repair.mjs` | — | Node-only unit checks for `shoppingRepair.js` (no Chrome) |
| `scripts/shot.mjs <url> <out.png> [w] [h]` | 9226 | Screenshot of a route |
| `scripts/shot-features.mjs` | 9227 | Staged feature screenshots into `docs-shots/` |

Workflow:

```sh
npm run build                                   # must pass
npm run preview -- --port 4173 --strictPort     # run in background
node scripts/verify-dom.mjs "http://localhost:4173/#/" "http://localhost:4173/#/inventory" "http://localhost:4173/#/shopping" "http://localhost:4173/#/catalog" "http://localhost:4173/#/assistant" "http://localhost:4173/#/settings"
node scripts/verify-interactions.mjs            # exit 0 = all pass
node scripts/verify-wipe.mjs                    # 14/14
node scripts/verify-sync-errors.mjs             # 15/15
node scripts/unit-shopping-repair.mjs           # all pass
```

**Rule (added 2026-12-19):** any change to `src/` or `scripts/` must re-run
the full suite above before committing. Ad-hoc `.dsh-debug/` scripts alone
are not enough — the 2026-12-19 UI round shipped `ef410e4` (toggle-style
status chips) verified only with those, silently breaking
`verify-interactions.mjs` (it still clicked the removed "All" chip); the
gap was only caught by the next full-suite run.

CDP helper pattern: spawn Chrome with `--headless=new
--user-data-dir=<temp> --remote-debugging-port=<port>`, connect via
`/json/list` + WebSocket, use `Runtime.evaluate` with `awaitPromise: true`
for promises. React controlled inputs need the native value setter
(`Object.getOwnPropertyDescriptor(proto, 'value').set`) plus a dispatched
`input` event. Modal inputs: scope queries to the last
`div.fixed.inset-0` (page inputs come first in DOM order, and qty/price
inputs also carry the `.field` class — select by placeholder instead).
