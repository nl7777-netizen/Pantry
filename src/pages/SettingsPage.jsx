import React, { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Sparkles, KeyRound, Plug, RefreshCw, Loader2, CheckCircle2, XCircle,
  Github, Download, Upload, Trash2, X, Eraser, AlertTriangle,
} from 'lucide-react'
import { db, getSettings, setSettings } from '../db/db.js'
import { clearDemoData, WIPED_FLAG } from '../db/seed.js'
import { clearPantryAndShopping } from '../services/inventory.js'
import Modal from '../components/Modal.jsx'
import {
  testLm, testGemini, lmListModels, geminiListModels, friendlyError,
} from '../services/ai/providers.js'
import { downloadBackup, importBackup } from '../services/sync/backup.js'
import { syncNow, verifyToken } from '../services/sync/gist.js'
import { useToast } from '../components/Toast.jsx'

export default function SettingsPage() {
  const settings = useLiveQuery(() => getSettings(), [])
  const [tab, setTab] = useState('ai')

  const tabs = [
    { id: 'ai', label: 'AI & Connection' },
    { id: 'sync', label: 'Sync & Backup' },
    { id: 'prefs', label: 'Preferences' },
    { id: 'data', label: 'Data' },
  ]

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Settings</h1>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'chip-on' : 'chip-off'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'ai' && <AiHub settings={settings} />}
      {tab === 'sync' && <SyncHub settings={settings} />}
      {tab === 'prefs' && <Prefs settings={settings} />}
      {tab === 'data' && <DataZone settings={settings} />}
    </div>
  )
}

/* ═══════════════════ AI & Connection Hub ═══════════════════ */

// Preset model choices shown without needing "List models" (which resets on
// every remount). The saved value is always added as an option below so the
// select can never lose track of what is stored.
const PRESET_MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash']

// True when the app itself is served over plain HTTP from a LAN host (e.g.
// http://192.168.1.75:8080 via `npm run lan`) — then the LLM proxy on the same
// origin is one tap away instead of typing the PC's IP.
const isLanOrigin =
  typeof window !== 'undefined' &&
  window.location.protocol === 'http:' &&
  !['localhost', '127.0.0.1'].includes(window.location.hostname)

function AiHub({ settings }) {
  // Settings arrive async (IndexedDB) — don't render the forms until they do,
  // or the useState initializers would see an empty object.
  if (!settings) return <p className="text-sm text-ink/40 py-6 text-center">Loading…</p>
  return <AiHubForm s={settings} />
}

function AiHubForm({ s }) {
  const [lm, setLm] = useState(() => ({ ...s.ai.lm }))
  const [gemini, setGemini] = useState(() => ({ ...s.ai.gemini }))
  const [routing, setRouting] = useState(() => ({ ...s.ai.routing }))
  const [lmModels, setLmModels] = useState([])
  const [gmModels, setGmModels] = useState([])
  const [busyLm, setBusyLm] = useState(false)
  const [busyGm, setBusyGm] = useState(false)
  const [lmTest, setLmTest] = useState(null)
  const [gmTest, setGmTest] = useState(null)
  const [testingLm, setTestingLm] = useState(false)
  const [testingGm, setTestingGm] = useState(false)
  const toast = useToast()

  const saveLm = () => setSettings({ ai: { lm } })
  const saveGemini = () => setSettings({ ai: { gemini } })
  const saveRouting = () => setSettings({ ai: { routing } })

  const fetchLmModels = async () => {
    setBusyLm(true)
    try {
      const models = await lmListModels(lm)
      setLmModels(models)
      if (!lm.chatModel && models.length) setLm((x) => ({ ...x, chatModel: models[0] }))
      if (!lm.visionModel && models.length) setLm((x) => ({ ...x, visionModel: models[0] }))
    } catch (e) {
      toast('Could not fetch models: ' + friendlyError(e) + ' — make sure the local LLM server is running (on this PC http://127.0.0.1:8000/v1; from another device run "npm run lan" on this PC and use the LAN address it prints).', { timeout: 9000 })
    } finally {
      setBusyLm(false)
    }
  }

  const fetchGmModels = async () => {
    if (!gemini.apiKey) return toast('Add your Gemini API key first')
    setBusyGm(true)
    setGmModels([])
    try {
      const models = await geminiListModels(gemini.apiKey)
      setGmModels(models)
    } catch (e) {
      toast('Could not fetch Gemini models: ' + friendlyError(e), { timeout: 7000 })
    } finally {
      setBusyGm(false)
    }
  }

  const runTestLm = async () => {
    setTestingLm(true)
    setLmTest(null)
    try {
      setLmTest(await testLm(lm))
    } catch (e) {
      // testLm resolves {ok:false} on failure; this guard keeps the button
      // from sticking on the spinner if that contract ever changes.
      setLmTest({ ok: false, provider: 'lm', error: e?.message || 'Test failed' })
    } finally {
      setTestingLm(false)
    }
  }

  const runTestGm = async () => {
    setTestingGm(true)
    setGmTest(null)
    try {
      setGmTest(await testGemini(gemini))
    } catch (e) {
      // Same guard as runTestLm: the spinner must always clear.
      setGmTest({ ok: false, provider: 'gemini', error: e?.message || 'Test failed' })
    } finally {
      setTestingGm(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Local LLM — Brilliance/Radiance */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-ink text-white flex items-center justify-center">
            <Plug size={16} />
          </span>
          <div>
            <h2 className="font-bold">Local LLM <span className="text-xs font-semibold text-ink/40">(Brilliance / Radiance)</span></h2>
            <p className="text-[11px] text-ink/45">OpenAI-compatible server on this PC or your LAN. Keys & URLs stay in this browser only.</p>
          </div>
        </div>
        <label className="block text-xs font-bold text-ink/50">
          Base URL
          <input className="field mt-1" value={lm.baseUrl} onChange={(e) => setLm((x) => ({ ...x, baseUrl: e.target.value }))} placeholder="http://127.0.0.1:8000/v1" />
        </label>
        {isLanOrigin && (
          <button
            type="button"
            className="text-[11px] font-semibold text-terra-600"
            onClick={() => setLm((x) => ({ ...x, baseUrl: window.location.origin + '/v1' }))}
          >
            Use this page's address (/v1) — LAN/phone setup
          </button>
        )}
        {isLanOrigin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(lm.baseUrl || '') && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
            Heads-up: this page is served from <b>{window.location.host}</b>, not localhost — <code>127.0.0.1</code> points at
            <i>this</i> device, so a phone can't reach the PC's LLM server through it. Tap the button above to use this page's
            address instead.
          </p>
        )}
        <label className="block text-xs font-bold text-ink/50">
          API key <span className="font-normal text-ink/35">(optional locally)</span>
          <input type="password" className="field mt-1" value={lm.key} onChange={(e) => setLm((x) => ({ ...x, key: e.target.value }))} placeholder="leave empty for local servers" />
        </label>
        <div className="flex items-end gap-2">
          <button className="btn-soft text-xs" onClick={fetchLmModels} disabled={busyLm}>
            {busyLm ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Fetch models
          </button>
          <button className="btn-soft text-xs" onClick={runTestLm} disabled={testingLm}>
            {testingLm ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Test connection
          </button>
          <button className="btn-primary text-xs ml-auto" onClick={saveLm}>Save</button>
        </div>
        {lmTest && (
          <div className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${lmTest.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {lmTest.ok ? (
              <span className="flex items-center gap-1.5"><CheckCircle2 size={13} /> Connected. {lmTest.models.length} model(s): {lmTest.models.slice(0, 3).join(', ')}{lmTest.models.length > 3 ? '…' : ''}</span>
            ) : (
              <span className="flex items-center gap-1.5"><XCircle size={13} /> {lmTest.error}</span>
            )}
          </div>
        )}
        {lmModels.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block text-xs font-bold text-ink/50">
              Text / Chat model
              <select className="field mt-1" value={lm.chatModel} onChange={(e) => setLm((x) => ({ ...x, chatModel: e.target.value }))}>
                <option value="">— select —</option>
                {lmModels.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink/50">
              Vision model
              <select className="field mt-1" value={lm.visionModel} onChange={(e) => setLm((x) => ({ ...x, visionModel: e.target.value }))}>
                <option value="">— select —</option>
                {lmModels.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
          </div>
        )}
        {Object.values(routing).includes('lm') && (!lm.chatModel || !lm.visionModel) && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
            {(!lm.chatModel && !lm.visionModel)
              ? 'No models selected yet'
              : !lm.chatModel
                ? 'No text/chat model selected yet'
                : 'No vision model selected yet'}{' '}
            — tasks routed to the Local LLM will fall back to the other provider until you fetch models, pick one, and press Save.
          </p>
        )}
        <div className="rounded-xl bg-creamdark/50 p-3 text-[11px] leading-relaxed text-ink/60">
          <b>On this PC:</b> the Brilliance (Radiance) server listens at <code>http://127.0.0.1:8000/v1</code> — the default above.
          <b> Phone / other devices on the same Wi-Fi:</b> run <code>npm run lan</code> on this PC, open the app at the
          address it prints (e.g. <code>http://192.168.1.75:8080</code>), and the LAN server proxies <code>/v1</code> to
          Brilliance on the same origin — no CORS setup needed. From <b>GitHub Pages (HTTPS)</b>, browsers block mixed
          content, so plain <code>http://</code> local URLs won't load there — use the LAN server, or an HTTPS tunnel
          (e.g. Tailscale / Cloudflare Tunnel) and put that URL here.
        </div>
      </section>

      {/* Gemini */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-terra-500 text-white flex items-center justify-center">
            <Sparkles size={16} />
          </span>
          <div>
            <h2 className="font-bold">Google AI Studio <span className="text-xs font-semibold text-ink/40">(Gemini, free tier)</span></h2>
            <p className="text-[11px] text-ink/45">Key stored locally. Includes Google Search grounding for exact product ID.</p>
          </div>
        </div>
        <label className="block text-xs font-bold text-ink/50">
          Gemini API key
          <input type="password" className="field mt-1" value={gemini.apiKey} onChange={(e) => setGemini((x) => ({ ...x, apiKey: e.target.value }))} placeholder="AIza…" />
        </label>
        <div className="flex items-end gap-2">
          <button className="btn-soft text-xs" onClick={fetchGmModels} disabled={busyGm}>
            {busyGm ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} List models
          </button>
          <button className="btn-soft text-xs" onClick={runTestGm} disabled={testingGm}>
            {testingGm ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Test key
          </button>
          <button className="btn-primary text-xs ml-auto" onClick={saveGemini}>Save</button>
        </div>
        {gmTest && (
          <div className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${gmTest.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            {gmTest.ok ? (
              <span className="flex items-center gap-1.5"><CheckCircle2 size={13} /> Key works. {gmTest.models.length} model(s) available.</span>
            ) : (
              <span className="flex items-center gap-1.5"><XCircle size={13} /> {gmTest.error}</span>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block text-xs font-bold text-ink/50">
            Model (fast vision/search)
            <select className="field mt-1" value={gemini.model} onChange={(e) => setGemini((x) => ({ ...x, model: e.target.value, customModel: '' }))}>
              {PRESET_MODELS.map((m) => (
                <option key={m} value={m}>{m === PRESET_MODELS[0] ? `${m} (recommended)` : m}</option>
              ))}
              {gmModels.filter((m) => !PRESET_MODELS.includes(m)).map((m) => <option key={m} value={m}>{m}</option>)}
              {![...PRESET_MODELS, ...gmModels].includes(gemini.model) && (
                <option value={gemini.model}>{gemini.model} (saved)</option>
              )}
            </select>
          </label>
          <label className="block text-xs font-bold text-ink/50">
            Custom override
            <input className="field mt-1" value={gemini.customModel} onChange={(e) => setGemini((x) => ({ ...x, customModel: e.target.value }))} placeholder="optional exact model id" />
          </label>
        </div>
      </section>

      {/* Routing */}
      <section className="card p-4 space-y-3">
        <h2 className="font-bold flex items-center gap-2">
          <RefreshCw size={15} className="text-terra-500" /> Smart routing & fallback
        </h2>
        <p className="text-[11px] text-ink/50 leading-relaxed">
          Pick the primary provider per task. If it's unreachable (e.g. you're at the supermarket and the local LLM is offline),
          the app automatically falls back to the other configured provider.
        </p>
        {(['identify', 'receipt', 'recipes']).map((task) => (
          <div key={task} className="flex items-center gap-2">
            <span className="text-xs font-bold text-ink/60 w-40">
              {task === 'identify' ? 'Product photo lookup' : task === 'receipt' ? 'Receipt scan' : 'Recipe & meal assistant'}
            </span>
            <div className="flex gap-1.5">
              {['gemini', 'lm'].map((p) => (
                <button
                  key={p}
                  className={routing[task] === p ? 'chip-on' : 'chip-off'}
                  onClick={() => setRouting((r) => ({ ...r, [task]: p }))}
                >
                  {p === 'gemini' ? 'Gemini' : 'Local LLM'}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="flex justify-end">
          <button className="btn-primary text-xs" onClick={saveRouting}>Save routing</button>
        </div>
      </section>
    </div>
  )
}

/* ═══════════════════ Sync & Backup ═══════════════════ */

function SyncHub({ settings }) {
  if (!settings) return <p className="text-sm text-ink/40 py-6 text-center">Loading…</p>
  return <SyncHubForm s={settings} />
}

function SyncHubForm({ s }) {
  const toast = useToast()
  const [sync, setSync] = useState(() => ({ ...s.sync }))
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [check, setCheck] = useState(null) // {busy} | {ok, msg}
  const fileRef = useRef(null)

  // Pasted tokens/IDs routinely carry stray whitespace or newlines — trim
  // before they ever reach storage or the API.
  const cleaned = () => ({
    ...sync,
    token: String(sync.token || '').trim(),
    gistId: String(sync.gistId || '').trim(),
  })

  const save = () => {
    const c = cleaned()
    setSync(c)
    setSettings({ sync: c })
  }

  const doCheckToken = async () => {
    setCheck({ busy: true })
    try {
      const { login } = await verifyToken(sync.token)
      setCheck({ ok: true, msg: login ? `Token OK — GitHub account: ${login}` : 'Token OK' })
    } catch (e) {
      setCheck({ ok: false, msg: friendlyError(e) })
    }
  }

  const doSync = async () => {
    setBusy(true)
    setStep('pull')
    try {
      // persist token first
      const c = cleaned()
      setSync(c)
      const latest = await getSettings()
      const merged = { ...latest, sync: c }
      await setSettings({ sync: c })
      const res = await syncNow(merged, (st) => setStep(st))
      setSync((x) => ({ ...x, gistId: res.gistId, lastSyncAt: res.at }))
      // Re-read persisted settings: the `sync` closure can be stale if the
      // user saved token/gist edits while the sync was running.
      const persisted = await getSettings()
      await setSettings({ sync: { ...persisted.sync, gistId: res.gistId, lastSyncAt: res.at } })
      // `recovered` = the gist's old single file was over GitHub's 900 KiB API
      // read cap and unreadable on every device; this device's data was
      // re-pushed to it as chunks. Worth telling the user, because records
      // that existed only in the unreadable remote (and on no other device)
      // are not in this push.
      toast(
        res.recovered
          ? 'Synced ✓ — heads-up: the Gist file GitHub held was too large for its API to read back (900 KB limit), so this device\'s data was re-pushed to it. Other devices can now sync normally.'
          : `Synced ✓ — ${res.counts.items.length} items, ${res.counts.catalog.length} products${res.login ? ` · ${res.login}` : ''}`,
        res.recovered ? { timeout: 9000 } : undefined
      )
    } catch (e) {
      toast(`Sync failed: ${friendlyError(e)}`)
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  const doImport = async (file) => {
    if (!file) return
    try {
      const state = await importBackup(file, { merge: true })
      toast(`Imported ${state.data.items.length} items & ${state.data.catalog.length} products (merged)`)
    } catch (e) {
      toast(`Import failed: ${e.message}`)
    } finally {
      // Guard: the component may have unmounted (navigated away) mid-import.
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // Read from the live settings row (not the local edit state) so a background
  // auto-sync refreshes this label the moment its result lands.
  const lastAt = s.sync?.lastSyncAt ? new Date(s.sync.lastSyncAt).toLocaleString('en-AU') : 'never'

  return (
    <div className="space-y-4">
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-ink text-white flex items-center justify-center">
            <Github size={16} />
          </span>
          <div>
            <h2 className="font-bold">GitHub Gist sync <span className="text-xs font-semibold text-ink/40">(free, any number of devices)</span></h2>
            <p className="text-[11px] text-ink/45">
              Share one <b>private</b> gist between household phones. Token never leaves this browser.
            </p>
          </div>
        </div>
        <label className="block text-xs font-bold text-ink/50">
          Personal Access Token <span className="font-normal text-ink/35">(classic, scope: gist)</span>
          <input
            type="password"
            className="field mt-1"
            value={sync.token}
            onChange={(e) => {
              setSync((x) => ({ ...x, token: e.target.value }))
              setCheck(null)
            }}
            placeholder="ghp_…"
            autoComplete="off"
          />
        </label>
        {check && (
          <p className={`text-[11px] leading-snug ${check.busy ? 'text-ink/45' : check.ok ? 'text-green-600' : 'text-red-500'}`}>
            {check.busy ? 'Checking token…' : check.msg}
          </p>
        )}
        <label className="block text-xs font-bold text-ink/50">
          Gist ID <span className="font-normal text-ink/35">(auto-created on first sync — paste here on each additional device)</span>
          <input className="field mt-1" value={sync.gistId} onChange={(e) => setSync((x) => ({ ...x, gistId: e.target.value }))} placeholder="e.g. a1b2c3…" />
        </label>
        <div className="flex items-center gap-2">
          <button className="btn-primary text-xs" onClick={doSync} disabled={busy || !String(sync.token || '').trim()}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {busy ? `Syncing (${step})…` : 'Sync now'}
          </button>
          <button className="btn-soft text-xs" onClick={doCheckToken} disabled={busy || !String(sync.token || '').trim()}>
            {check?.busy ? <Loader2 size={14} className="animate-spin" /> : null}
            Check token
          </button>
          <button className="btn-soft text-xs" onClick={save}>Save token</button>
          <span className="text-[11px] text-ink/45 ml-auto">Last synced: {lastAt}</span>
        </div>
        <label className="flex items-start gap-2 text-[11px] leading-snug text-ink/60 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 accent-ink"
            checked={s.sync.autoSync !== false}
            onChange={(e) => setSettings({ sync: { autoSync: e.target.checked } })}
          />
          <span>
            <b>Auto-sync</b> — pulls &amp; merges automatically when you open the app and
            whenever you return to it. <span className="text-ink/35">(active once a token + Gist ID are set; the button above still works anytime)</span>
          </span>
        </label>
        <div className="rounded-xl bg-creamdark/50 p-3 text-[11px] leading-relaxed text-ink/60">
          <b>Setup:</b> GitHub → Settings → Developer settings → Personal access tokens → <b>Tokens (classic)</b> → <b>Generate
          new token (classic)</b>, tick only <b>gist</b> — fine-grained tokens do <b>not</b> support Gist sync. Use <b>Check
          token</b> to verify before syncing. Create the gist once on the first device (Sync now), copy the Gist ID shown here, then
          enter the same token + Gist ID on every additional device — 3rd, 4th, as many as you like — and hit Sync now. Merges use
          per-item timestamps (newer wins); deletions propagate for 30 days. After the first sync each device keeps itself current
          automatically — see <b>Auto-sync</b> above.
        </div>
      </section>

      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-green-600 text-white flex items-center justify-center">
            <Download size={16} />
          </span>
          <div>
            <h2 className="font-bold">Manual JSON backup</h2>
            <p className="text-[11px] text-ink/45">Instant export of everything — items, catalog, zones, list, settings.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn-soft text-xs flex-1" onClick={() => downloadBackup()}>
            <Download size={14} /> Export JSON
          </button>
          <button className="btn-soft text-xs flex-1" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => doImport(e.target.files?.[0])} />
        </div>
        <p className="text-[11px] text-ink/45">Import merges with what's here (newer records win). Email the file to yourself or store it anywhere you like.</p>
      </section>
    </div>
  )
}

/* ═══════════════════ Preferences ═══════════════════ */

function Prefs({ settings }) {
  const s = settings || {}
  return (
    <div className="card p-4 space-y-4">
      <div>
        <h2 className="font-bold">Units</h2>
        <p className="text-[11px] text-ink/50 mb-2">Quantities are stored in metric; imperial display is a conversion only.</p>
        <div className="flex gap-1.5">
          {['metric', 'imperial'].map((u) => (
            <button
              key={u}
              className={s.units === u ? 'chip-on' : 'chip-off'}
              onClick={() => setSettings({ units: u })}
            >
              {u === 'metric' ? 'Metric (g, kg, mL, L)' : 'Imperial (oz, lb, fl oz)'}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-ink/45 leading-relaxed">
        Tip: install the app to your home screen (iOS Share → Add to Home Screen, Android menu → Install app) for the
        full-screen, offline, kitchen-friendly experience.
      </p>
    </div>
  )
}

/* ═══════════════════ Data zone ═══════════════════ */

function DataZone({ settings }) {
  const toast = useToast()
  const s = settings || {}
  // Live counts so the clear section and its warning can state exactly what
  // will be removed (and the button can disable itself when there's nothing
  // to clear).
  const itemCount = useLiveQuery(() => db.items.count(), []) ?? 0
  const shoppingCount = useLiveQuery(() => db.shopping.count(), []) ?? 0
  const [showClear, setShowClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  // In-app Modal confirms for the two destructive one-click actions (the old
  // window.confirm dialogs were blocked in some embedded browsers).
  const [showDemoClear, setShowDemoClear] = useState(false)
  const [showWipe, setShowWipe] = useState(false)

  const clearDemo = async () => {
    await clearDemoData()
    // Keep `seeded` true: first-run seeding must not run again on the next
    // launch, or the demo set the user just cleared would come straight back.
    await setSettings({ seeded: true })
    toast('Demo data cleared')
  }

  const wipeAll = async () => {
    try {
      // Out-of-band marker: the database (including the `seeded` flag) is about
      // to be deleted, so first-run seeding would otherwise load the household
      // pantry straight back — "delete everything" must leave an empty app.
      try { localStorage.setItem(WIPED_FLAG, '1') } catch { /* storage unavailable — degrade to re-seed */ }
      // Close this page's connection first so it cannot block its own delete.
      try { await db.close() } catch { /* a live transaction may be in flight; the delete request will wait for the connection to drop on unload */ }
      // IDBRequest is event-based, not a promise: `await indexedDB.deleteDatabase(...)`
      // resolves immediately and hides both the real outcome and any failure.
      // Wrap it so the toast and reload only run once the delete has actually
      // completed — or is provably queued behind another tab holding the DB.
      const blocked = await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase('PantryDB')
        req.onsuccess = () => resolve(false)
        req.onerror = () => reject(req.error || new Error('deleteDatabase failed'))
        req.onblocked = () => resolve(true)
      })
      toast(blocked
        ? 'Wipe queued — close your other Pantry tabs; this device reloads clean once they do.'
        : 'All data deleted — reload the app')
      setTimeout(() => window.location.reload(), 1200)
    } catch (e) {
      toast(`Could not wipe: ${e.message}`)
    }
  }

  const confirmClear = async () => {
    setClearing(true)
    try {
      const { items, shopping } = await clearPantryAndShopping()
      setShowClear(false)
      toast(`Pantry & shopping list cleared — ${items} stock item${items === 1 ? '' : 's'}, ${shopping} list entr${shopping === 1 ? 'y' : 'ies'}`)
    } catch (e) {
      toast(`Could not clear: ${e.message}`)
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="card p-4 space-y-2">
        <h2 className="font-bold flex items-center gap-2 text-amber-700">
          <Trash2 size={15} /> Demo data
        </h2>
        <p className="text-[11px] text-ink/50">
          The app started with {s.seeded ? 'seeded sample groceries' : 'no samples'} so it looks alive. Clear it any time.
        </p>
        <button className="btn-danger text-xs" onClick={() => setShowDemoClear(true)}>
          <Trash2 size={13} /> Clear demo data
        </button>
      </section>
      <section className="card p-4 space-y-2">
        <h2 className="font-bold flex items-center gap-2 text-amber-700">
          <Eraser size={15} /> Clear pantry & shopping list
        </h2>
        <p className="text-[11px] text-ink/50">
          Remove every stock item ({itemCount}) and shopping-list entry ({shoppingCount}) in one go.
          Your product catalog, zones, receipts and settings are kept.
        </p>
        <button
          className="btn-danger text-xs disabled:opacity-40 disabled:cursor-not-allowed"
          onClick={() => setShowClear(true)}
          disabled={!itemCount && !shoppingCount}
        >
          <Trash2 size={13} /> Clear pantry & shopping list
        </button>
      </section>
      <section className="card p-4 space-y-2 border-red-200">
        <h2 className="font-bold flex items-center gap-2 text-red-600">
          <X size={15} /> Danger zone
        </h2>
        <p className="text-[11px] text-ink/50">Wipe the entire local database on this device.</p>
        <button className="btn-danger text-xs" onClick={() => setShowWipe(true)}>
          <Trash2 size={13} /> Delete all local data
        </button>
      </section>
      <p className="text-[11px] text-ink/45 leading-relaxed px-1">
        Your data lives in this browser's IndexedDB. Use JSON export (Sync & Backup) or Gist sync to keep a backup or move
        to a new phone.
      </p>
      {showClear && (
        <Modal
          title="Clear pantry & shopping list?"
          onClose={() => { if (!clearing) setShowClear(false) }}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-soft text-xs" onClick={() => setShowClear(false)} disabled={clearing}>
                Cancel
              </button>
              <button className="btn-danger text-xs" onClick={confirmClear} disabled={clearing}>
                {clearing ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                {clearing ? 'Clearing…' : `Yes, clear ${itemCount + shoppingCount} ${itemCount + shoppingCount === 1 ? 'entry' : 'entries'}`}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5">
              <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-[13px] leading-relaxed text-red-700">
                <b>This cannot be undone.</b> All {itemCount} stock item{itemCount === 1 ? '' : 's'} and{' '}
                {shoppingCount} shopping-list entr{shoppingCount === 1 ? 'y' : 'ies'} will be permanently
                deleted from this device.
              </p>
            </div>
            <p className="text-[12px] text-ink/55 leading-relaxed">
              Kept: your product catalog, storage zones, receipt history and settings. For a safety net,
              export a JSON backup first (Settings → Sync & Backup) — you can restore it any time.
            </p>
          </div>
        </Modal>
      )}
      {showDemoClear && (
        <Modal
          title="Remove demo data?"
          onClose={() => setShowDemoClear(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-soft text-xs" onClick={() => setShowDemoClear(false)}>
                Cancel
              </button>
              <button className="btn-danger text-xs" onClick={async () => { setShowDemoClear(false); await clearDemo() }}>
                <Trash2 size={13} /> Yes, clear everything
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5">
              <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-[13px] leading-relaxed text-red-700">
                This clears <b>ALL items, catalog products and the shopping list</b>. First-run demo
                data will not come back afterwards.
              </p>
            </div>
          </div>
        </Modal>
      )}
      {showWipe && (
        <Modal
          title="Delete EVERYTHING?"
          onClose={() => setShowWipe(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-soft text-xs" onClick={() => setShowWipe(false)}>
                Cancel
              </button>
              <button className="btn-danger text-xs" onClick={async () => { setShowWipe(false); await wipeAll() }}>
                <Trash2 size={13} /> Yes, wipe all data
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5">
              <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-[13px] leading-relaxed text-red-700">
                The entire local database on this device will be wiped — items, catalog, shopping
                list, receipts, zones and settings. <b>This cannot be undone.</b>
              </p>
            </div>
            <p className="text-[12px] text-ink/55 leading-relaxed">
              Export a JSON backup first (Settings → Sync &amp; Backup) if you might want it back.
            </p>
          </div>
        </Modal>
      )}
    </div>
  )
}
