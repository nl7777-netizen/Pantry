# 🥫 Pantry — Home Stock & Fridge Manager

A warm, tactile, **offline-first PWA** for tracking what's in your pantry, fridge, freezer and on the counter — with AI product identification from a photo, a supermarket-aisle quick check, smart shopping lists, and free household sync.

- **Stack:** React + Vite + Tailwind CSS · **IndexedDB (Dexie.js)** storage · **hash routing** (refreshes never 404 on GitHub Pages)
- **PWA:** manifest + icons + service worker → install on iOS/Android home screens, works offline
- **AI (optional):** Local LLM — Brilliance/Radiance (OpenAI-compatible) **and** Google AI Studio (Gemini free tier) with smart routing + automatic fallback
- **Free hosting:** GitHub Pages via GitHub Actions — no backend, no paid services

---

## ✨ Features

| Area | What you get |
|---|---|
| **Icon system** | 100+ curated illustrated food icons, color-coded categories, auto-icon matcher, searchable icon picker with tints, or your own product photo thumbnail |
| **Views** | Visual Icon Grid · Compact List · Storage Zone Board |
| **Freshness** | Traffic-light badges — 🟢 Fresh / 🟠 Use soon (≤5 days) / 🔴 Expired — plus an **Expiring Soon** priority strip on the dashboard |
| **Snap & Identify** | Camera (`capture="environment"`), upload, or live **barcode scan** → internal catalog → Open Food Facts → Vision AI with **Google Search grounding** → editable confirmation card → saved to the internal catalog for instant reuse next time |
| **Inventory** | Quantities + units (metric default, imperial toggle), zones & sub-shelves, purchase/expiry dates, opened toggle, low-stock thresholds, notes, 1-tap +/−, “Used half / Finished” presets, undo toasts |
| **Shopping list** | Auto-suggests when items hit 0 / go low, aisle-grouped with icons, suggested low-stock strip, **one-tap “Restock purchased items”** |
| **In the aisle** | Instant search + In Stock / Low / Out chips so you check before buying at the supermarket |
| **AI Kitchen Assistant** | “What can I cook?” from current stock, prioritizing expiring ingredients, dietary prefs + time filters, have-vs-missing ingredients, 1-tap “add missing to shopping list”. Falls back to a local rule engine with no AI configured |
| **Catalog manager** | Browse/edit saved products, change icons, merge duplicates, 1-tap restock |
| **Household sync** | JSON export/import **and** optional **private GitHub Gist sync** (timestamp merge, deletions propagate) |
| **Batch mode** | Rapidly restock from frequently-bought catalog items after a grocery run |

---

## 🚀 Deploy free on GitHub Pages

1. **Push this folder to a new GitHub repo** (e.g. `my-pantry`):
   ```bash
   git init && git add -A && git commit -m "Pantry app"
   git remote add origin https://github.com/<you>/my-pantry.git
   git push -u origin main
   ```
2. In the repo: **Settings → Pages → Build and deployment → Source: “GitHub Actions”**. That's it — the included [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds with the correct `base` path (it reads `GITHUB_REPOSITORY` on the Actions runner) and deploys to Pages automatically on every push to `main`.
3. Wait ~1 minute, then open `https://<you>.github.io/my-pantry/`.

> `base` is computed at build time: locally it's `/`, on CI it's `/<repo>/`. Hash routing means deep links and refreshes work with zero server config.

**Install on your phone:** open the site → share/menu → *Add to Home Screen* (iOS) or *Install app* (Android). It runs full-screen, offline, and from the home screen like a native app.

---

## 🔑 Get a free Google AI Studio API key (Gemini)

1. Go to **https://aistudio.google.com** and sign in with a Google account.
2. Click **Get API key** → **Create API key** (no credit card needed for the free tier).
3. Paste the key into **Settings → AI & Connection → Google AI Studio**.
4. Optionally hit **List models** to verify, then **Save**.

With the key set, **Snap & Identify** uses `gemini-2.5-flash` with **Google Search grounding** to find the exact real-world product (brand, pack size, URL, shelf life). Free tier limits are generous for personal pantry use.

---

## 💻 Connect the local LLM — Brilliance/Radiance (PC + phone on the same Wi-Fi)

The app works with any OpenAI-compatible server. On this PC it's tuned for the **Brilliance (Radiance)** server (`radiance.exe`), which serves the `qwen4-35b-a3b` model — chat, vision and tool use — at `http://127.0.0.1:8000/v1` with CORS enabled.

### On the PC

1. Start Brilliance/Radiance (its config already binds `127.0.0.1:8000`).
2. Open the app → **Settings → AI & Connection → Local LLM**. The base URL defaults to `http://127.0.0.1:8000/v1` — press **Fetch models**, pick `qwen4-35b-a3b` for both *Chat model* and *Vision model* (it's multimodal), then **Test connection**.

> The default base URL only works when the app itself runs on the same PC. On the live GitHub Pages site (HTTPS), browsers block plain-`http://` local addresses (mixed content) — use the LAN server below, or an HTTPS tunnel.

### Phone on the same Wi-Fi (LAN server)

Radiance listens on `127.0.0.1` only, so the phone can't reach it directly. The bundled **LAN server** serves the app *and* proxies `/v1` to Brilliance on one origin — no CORS setup, no mixed content, no firewall changes on the LLM port:

1. On the PC, from this folder: `npm run lan` (leave it running). It also starts hidden at logon via the **Pantry LAN Server** shortcut in your Startup folder (`scripts/lan-server-start.vbs`).
2. On the phone (same Wi-Fi), open `http://<PC's LAN IP>:8080` — e.g. `http://192.168.1.75:8080` (`ipconfig` → IPv4 address).
3. In the app: **Settings → AI & Connection → Local LLM** → tap *"Use this page's address (/v1)"* (or type `http://<PC's LAN IP>:8080/v1`) → **Fetch models** → select the model.

The LAN server is zero-dependency Node (`scripts/lan-server.mjs`): static files from `dist/` + a `/v1` reverse proxy to `http://127.0.0.1:8000`. Build first with `npm run build` if `dist/` is missing or stale. Health check: `http://localhost:8080/healthz`.

Notes:
- **Data stays per-device.** The phone and the PC each keep their own IndexedDB; use **Gist sync** (Settings → Sync & Backup) or JSON export/import to share stock between them.
- **Camera photos work** (file-input capture). The live **barcode scanner** needs a secure context, so on plain-HTTP LAN it falls back to manual barcode entry; it works normally on the HTTPS Pages site and on localhost.
- To stop autostart: delete the *Pantry LAN Server* shortcut from the Startup folder (`Win+R` → `shell:startup`).

### Away from home (optional)

- **Tailscale:** join both devices to the same tailnet and run `tailscale serve --bg 8000` on the PC — publishes Brilliance over HTTPS to tailnet devices at `https://<machine>.<tailnet>.ts.net`; use `https://<machine>.<tailnet>.ts.net/v1` as the base URL.
- **Cloudflare Tunnel / ngrok:** `cloudflared tunnel --url http://localhost:8000` and use the generated `https://…` URL.

Routing (Settings → *Smart routing & fallback*) lets you choose the primary per task; if it's unreachable — say, you're out at the shops and the local LLM is off — the other configured provider takes over automatically.

---

## 👥 Optional: private GitHub Gist sync (two phones, 100% free)

Perfect for a household: both phones share one private gist containing items, catalog, list and zones.

1. **Create a token:** GitHub → **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**. Scope: **`gist`** only. Copy it (`ghp_…`).
2. **Device A (the one with your data):** Settings → *Sync & Backup* → paste token → **Sync now**. The app creates a **private** gist and shows its **Gist ID**.
3. **Device B:** Settings → *Sync & Backup* → paste the **same token** and the **Gist ID** → **Sync now**. Done — both devices now merge automatically whenever you tap **Sync now**.
4. Conflicts are resolved per-record by timestamp (newer wins); deletions propagate for 30 days via tombstones.

> The token is stored **only in your browser's IndexedDB** and only ever sent to `api.github.com`. Anyone with the token can read/write that one gist, so keep it between household members.

---

## 🧰 Local development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build → dist/
npm run icons      # regenerate PWA PNG icons
```

**Headless smoke tests** (need a `npm run preview` server + local Chrome):

```bash
node scripts/verify-dom.mjs "http://localhost:4173/#/" "http://localhost:4173/#/settings"   # render check per route
node scripts/verify-interactions.mjs                                                         # click-through tests (opened toggle, icon/photo toggle, auto shopping)
node scripts/serve-prefix.mjs "/my-pantry" 4174                                              # simulate a GitHub Pages sub-path
```

First launch seeds ~15 realistic demo items (milk, eggs, spinach, rice, an already-expired ketchup, …). Remove them any time via **Settings → Data → Clear demo data**.

## 📁 Project structure

```
src/
  db/            Dexie schema, settings, seed data
  data/          food icon library (100+ SVG icons) + auto-icon matcher
  services/
    ai/          Local LLM (Brilliance/Radiance) & Gemini providers, identify pipeline, recipe assistant
    sync/        GitHub Gist sync, JSON export/import
    image.js     client-side compression/thumbnails
    offt.js      Open Food Facts barcode + search
    inventory.js qty changes, auto shopping, restock, catalog upserts
  components/    layout, cards, toasts, modals, icon picker, barcode scanner,
                 Snap & Identify flow, item form
  pages/         Dashboard, Inventory, Shopping, Catalog, Assistant, Settings
```

## 🔒 Privacy

All data (items, catalog, photos, API keys, tokens) lives in **your browser's IndexedDB**. Nothing is sent anywhere except: your chosen AI provider (when you trigger AI features), Open Food Facts (barcode lookup), and `api.github.com` (only when you tap Gist sync). No accounts, no telemetry, no tracking.
