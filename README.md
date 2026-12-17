# 🥫 Pantry — Home Stock & Fridge Manager

A warm, tactile, **offline-first PWA** for tracking what's in your pantry, fridge, freezer and on the counter — with AI product identification from a photo, a supermarket-aisle quick check, smart shopping lists, and free household sync.

- **Stack:** React + Vite + Tailwind CSS · **IndexedDB (Dexie.js)** storage · **hash routing** (refreshes never 404 on GitHub Pages)
- **PWA:** manifest + icons + service worker → install on iOS/Android home screens, works offline
- **AI (optional):** LM Studio (local, OpenAI-compatible) **and** Google AI Studio (Gemini free tier) with smart routing + automatic fallback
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

## 💻 Connect LM Studio (local / LAN / Tailscale)

LM Studio serves an OpenAI-compatible API, so the app can use your local models for both text and vision.

1. In LM Studio: **Developer tab → Start Server** (default port `1234`). Load a chat model (text) and a vision-capable model (e.g. `llava-phi-3`, `qwen2.5-vl`) for the two selectors.
2. **Enable CORS** in the Developer tab (LM Studio has a CORS toggle / custom-origin field). Without it, the browser blocks cross-origin calls from your Pages site.
3. Put the base URL in **Settings → AI → LM Studio → Base URL**:
   - Same computer as the app: `http://localhost:1234/v1` (works, but a local URL only helps when the app itself runs locally).
   - **From GitHub Pages (HTTPS) you cannot call a plain `http://` server** — browsers kill *mixed content*. Two free fixes:
     - **Tailscale (recommended):** join both the computer running LM Studio and your phone to the same Tailscale tailnet, then on that computer run `tailscale serve --bg 1234`. This publishes LM Studio over **HTTPS to tailnet devices** at `https://<machine>.<tailnet>.ts.net` — use `https://<machine>.<tailnet>.ts.net/v1` as the base URL. (A plain `http://100.x.y.z:1234` Tailscale IP will *not* work from an HTTPS site — it's still mixed content.)
     - **Cloudflare Tunnel:** run `cloudflared tunnel --url http://localhost:1234` and use the generated `https://…` URL as the base URL (ngrok works the same way).
4. Click **Fetch models**, pick your chat + vision models, **Test connection**, and **Save**.

Routing (Settings → *Smart routing & fallback*) lets you choose the primary per task; if it's unreachable — say, you're out at the shops and LM Studio is off — the other configured provider takes over automatically.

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
    ai/          LM Studio & Gemini providers, identify pipeline, recipe assistant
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
