# Local LLM & LAN

How the app's local-AI side works on this PC, and how the phone reaches it.

## The LLM server — Brilliance (Radiance)

- **Executable:** `C:\AI\Brilliance\build-win\hip\bin\radiance.exe`
- **Config:** `C:\AI\Brilliance\qwen4-35b-a3b.yaml` — binds `127.0.0.1:8000`,
  CORS `*`. Model `qwen4-35b-a3b` (vision + tools + reasoning;
  `reasoning_effort` selectable, `none` = fast).
- **⚠️ This server also backs the DSH session** running in this workspace.
  Never restart or kill it casually — check what it serves before any
  lifecycle operation.
- `/v1/models` lists the model; `/v1/chat/completions` works (reasoning
  models may return `reasoning_content` alongside `content` — the app reads
  `content` only).

## The app side

- Default local-LLM base URL: `http://127.0.0.1:8000/v1` (`src/db/db.js`),
  with a one-time migration off the old LM Studio `localhost:1234` default.
- Settings → AI & Connection → **Local LLM (Brilliance / Radiance)**;
  `qwen4-35b-a3b` is used for both chat and vision (multimodal).
- Routing default: gemini → local LLM fallback (per-task, Settings).

## The LAN server (phone on same Wi-Fi)

`scripts/lan-server.mjs` (`npm run lan`) — zero-dependency Node:

- Serves `dist/` (build first: `npm run build`) on `0.0.0.0:8080`, SPA
  fallback, `/healthz` endpoint.
- Reverse-proxies `/v1/*` → `http://127.0.0.1:8000` **on the same origin**:
  one URL defeats both CORS and the HTTPS mixed-content block the GitHub
  Pages site would impose. Dead upstream → 502 with a clear message.
- Phone flow: open `http://192.168.1.75:8080` → Settings → Local LLM →
  "Use this page's address (/v1)" → Fetch models → select.
- **Data is per-device** (IndexedDB). Share via Gist sync or JSON backup.
- Barcode scanning needs HTTPS (`getUserMedia`); camera capture
  (`<input capture>`) works over plain HTTP.

### Autostart (no admin needed)

- Startup-folder shortcut **Pantry LAN Server** →
  `wscript.exe "D:\Deepseek Workspace\Pantry App\scripts\lan-server-start.vbs"`
  → hidden `node scripts/lan-server.mjs` at logon.
- Remove: delete the shortcut (`Win+R` → `shell:startup`).
- Log: `%TEMP%\pantry-lan-server.log`.

### Firewall — already covered, no admin needed

Pre-existing inbound-allow rules for
`C:\users\nickl\appdata\local\pi-node\current\node.exe`, TCP **any port**,
Private **and** Public profiles. The LAN server runs under exactly that
exe, so port 8080 is already open. (If node ever moves, re-check with
`Get-NetFirewallRule | Get-NetFirewallApplicationFilter`.)

### Troubleshooting

- Phone can't connect: same Wi-Fi? PC IP still `192.168.1.75` (`ipconfig`)?
  LAN server running (`http://localhost:8080/healthz` on the PC)?
- 502 from `/v1/*`: Radiance isn't running — start it (see above; careful,
  it also serves DSH).
- Port 8080 busy: `$env:PORT=8090; npm run lan`.
- App shows "reasoning model returned no content": the model spent the whole
  token budget on `reasoning_content`; raise max tokens or set
  `reasoning_effort: 'none'` (the app's default request path already does).