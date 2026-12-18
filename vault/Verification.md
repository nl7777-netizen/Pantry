# Verification

All scripts drive headless Chrome over CDP (fresh temp profile per run, so
the demo seed runs). Chrome:
`C:\Program Files\Google\Chrome\Application\chrome.exe`.

| Script | CDP port | What it does |
|---|---|---|
| `scripts/verify-dom.mjs <urls…>` | 9222 | Renders routes, reports console errors/exceptions |
| `scripts/verify-interactions.mjs` | 9223 | 17 interaction tests: receipt flow, 3-zone assertions, nested-modal Escape, barcode-only identify, status/zone filters, imperial display |
| `scripts/shot.mjs <url> <out.png> [w] [h]` | 9226 | Screenshot of a route |
| `scripts/shot-features.mjs` | 9227 | Staged feature screenshots into `docs-shots/` |

Workflow:

```sh
npm run build                                   # must pass
npm run preview -- --port 4173 --strictPort     # run in background
node scripts/verify-dom.mjs "http://localhost:4173/#/" "http://localhost:4173/#/inventory" …
node scripts/verify-interactions.mjs            # exit 0 = all pass
```

CDP helper pattern: spawn Chrome with `--headless=new
--user-data-dir=<temp> --remote-debugging-port=<port>`, connect via
`/json/list` + WebSocket, use `Runtime.evaluate` with `awaitPromise: true`
for promises. React controlled inputs need the native value setter
(`Object.getOwnPropertyDescriptor(proto, 'value').set`) plus a dispatched
`input` event. Modal inputs: scope queries to the last
`div.fixed.inset-0` (page inputs come first in DOM order, and qty/price
inputs also carry the `.field` class — select by placeholder instead).
