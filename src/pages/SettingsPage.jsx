import React, { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Sparkles, KeyRound, Plug, RefreshCw, Loader2, CheckCircle2, XCircle,
  Github, Download, Upload, FolderPlus, Trash2, Plus, X,
} from 'lucide-react'
import { db, getSettings, setSettings } from '../db/db.js'
import { clearDemoData } from '../db/seed.js'
import {
  testLm, testGemini, lmListModels, geminiListModels, friendlyError,
} from '../services/ai/providers.js'
import { downloadBackup, importBackup } from '../services/sync/backup.js'
import { syncNow } from '../services/sync/gist.js'
import { uid } from '../db/db.js'
import { useToast } from '../components/Toast.jsx'

export default function SettingsPage() {
  const settings = useLiveQuery(() => getSettings(), [])
  const [tab, setTab] = useState('ai')
  const zones = useLiveQuery(() => db.zones.orderBy('order').toArray(), []) || []

  const tabs = [
    { id: 'ai', label: 'AI & Connection' },
    { id: 'sync', label: 'Sync & Backup' },
    { id: 'zones', label: 'Zones' },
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
      {tab === 'zones' && <ZonesManager zones={zones} />}
      {tab === 'prefs' && <Prefs settings={settings} />}
      {tab === 'data' && <DataZone settings={settings} />}
    </div>
  )
}

/* ═══════════════════ AI & Connection Hub ═══════════════════ */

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
      alert('Could not fetch models: ' + friendlyError(e) + '\n\nTip: LM Studio must be running, and CORS enabled (Developer tab) if you access it from a different origin — e.g. this page served over HTTPS.')
    } finally {
      setBusyLm(false)
    }
  }

  const fetchGmModels = async () => {
    if (!gemini.apiKey) return alert('Add your Gemini API key first')
    setBusyGm(true)
    setGmModels([])
    try {
      const models = await geminiListModels(gemini.apiKey)
      setGmModels(models)
    } catch (e) {
      alert('Could not fetch Gemini models: ' + friendlyError(e))
    } finally {
      setBusyGm(false)
    }
  }

  const runTestLm = async () => {
    setTestingLm(true)
    setLmTest(null)
    const res = await testLm(lm)
    setLmTest(res)
    setTestingLm(false)
  }

  const runTestGm = async () => {
    setTestingGm(true)
    setGmTest(null)
    const res = await testGemini(gemini)
    setGmTest(res)
    setTestingGm(false)
  }

  return (
    <div className="space-y-4">
      {/* LM Studio */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-ink text-white flex items-center justify-center">
            <Plug size={16} />
          </span>
          <div>
            <h2 className="font-bold">LM Studio <span className="text-xs font-semibold text-ink/40">(OpenAI-compatible)</span></h2>
            <p className="text-[11px] text-ink/45">Local or LAN. Keys & URLs stay in this browser only.</p>
          </div>
        </div>
        <label className="block text-xs font-bold text-ink/50">
          Base URL
          <input className="field mt-1" value={lm.baseUrl} onChange={(e) => setLm((x) => ({ ...x, baseUrl: e.target.value }))} placeholder="http://localhost:1234/v1" />
        </label>
        <label className="block text-xs font-bold text-ink/50">
          API key <span className="font-normal text-ink/35">(optional locally)</span>
          <input type="password" className="field mt-1" value={lm.key} onChange={(e) => setLm((x) => ({ ...x, key: e.target.value }))} placeholder="lm-studio / leave empty" />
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
        <div className="rounded-xl bg-creamdark/50 p-3 text-[11px] leading-relaxed text-ink/60">
          <b>Getting LM Studio reachable:</b> In LM Studio → Developer, start the local server and enable <b>CORS</b>
          (or set a custom CORS origin to this site). From <b>GitHub Pages (HTTPS)</b>, browsers block mixed content, so a
          plain <code>http://</code> local URL won't load — expose it with a Tailscale IP, or an HTTPS tunnel
          (e.g. Cloudflare Tunnel) and put that URL here. <code>http://localhost:1234/v1</code> only works when you open the
          app from your own computer.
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
              <option value="gemini-2.5-flash">gemini-2.5-flash (recommended)</option>
              <option value="gemini-2.5-pro">gemini-2.5-pro</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              {gmModels.map((m) => <option key={m}>{m}</option>)}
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
          Pick the primary provider per task. If it's unreachable (e.g. you're at the supermarket and LM Studio is offline),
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
                  {p === 'gemini' ? 'Gemini' : 'LM Studio'}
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
  const fileRef = useRef(null)

  const save = () => setSettings({ sync })

  const doSync = async () => {
    setBusy(true)
    setStep('pull')
    try {
      // persist token first
      const latest = await getSettings()
      const merged = { ...latest, sync }
      await setSettings({ sync })
      const res = await syncNow(merged, (st) => setStep(st))
      setSync((x) => ({ ...x, gistId: res.gistId, lastSyncAt: res.at }))
      await setSettings({ sync: { ...sync, gistId: res.gistId, lastSyncAt: res.at } })
      toast(`Synced ✓ — ${res.counts.items.length} items, ${res.counts.catalog.length} products`)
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
      fileRef.current.value = ''
    }
  }

  const lastAt = sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString() : 'never'

  return (
    <div className="space-y-4">
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-ink text-white flex items-center justify-center">
            <Github size={16} />
          </span>
          <div>
            <h2 className="font-bold">GitHub Gist sync <span className="text-xs font-semibold text-ink/40">(free, 2 devices)</span></h2>
            <p className="text-[11px] text-ink/45">
              Share one <b>private</b> gist between household phones. Token never leaves this browser.
            </p>
          </div>
        </div>
        <label className="block text-xs font-bold text-ink/50">
          Personal Access Token <span className="font-normal text-ink/35">(classic, scope: gist)</span>
          <input type="password" className="field mt-1" value={sync.token} onChange={(e) => setSync((x) => ({ ...x, token: e.target.value }))} placeholder="ghp_…" />
        </label>
        <label className="block text-xs font-bold text-ink/50">
          Gist ID <span className="font-normal text-ink/35">(auto-created on first sync — paste here on the 2nd device)</span>
          <input className="field mt-1" value={sync.gistId} onChange={(e) => setSync((x) => ({ ...x, gistId: e.target.value }))} placeholder="e.g. a1b2c3…" />
        </label>
        <div className="flex items-center gap-2">
          <button className="btn-primary text-xs" onClick={doSync} disabled={busy || !sync.token}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {busy ? `Syncing (${step})…` : 'Sync now'}
          </button>
          <button className="btn-soft text-xs" onClick={save}>Save token</button>
          <span className="text-[11px] text-ink/45 ml-auto">Last synced: {lastAt}</span>
        </div>
        <div className="rounded-xl bg-creamdark/50 p-3 text-[11px] leading-relaxed text-ink/60">
          <b>Setup:</b> GitHub → Settings → Developer settings → Personal access tokens → <b>Generate new (classic)</b>,
          tick only <b>gist</b>. Create the gist once on device A (Sync now), copy the Gist ID shown here, then enter the
          same token + Gist ID on device B and hit Sync now. Merges use per-item timestamps (newer wins); deletions
          propagate for 30 days.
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

/* ═══════════════════ Zones Manager ═══════════════════ */

function ZonesManager({ zones }) {
  const toast = useToast()
  const shelves = useLiveQuery(() => db.shelves.toArray(), []) || []
  const [newZone, setNewZone] = useState('')
  const [shelfFor, setShelfFor] = useState(null)
  const [newShelf, setNewShelf] = useState('')

  const addZone = async () => {
    const name = newZone.trim()
    if (!name) return
    await db.zones.add({ id: uid(), name, order: zones.length, kind: 'custom' })
    setNewZone('')
    toast(`Zone “${name}” added`)
  }

  const renameZone = async (z) => {
    const name = window.prompt('Rename zone', z.name)
    if (name && name.trim()) {
      await db.zones.update(z.id, { name: name.trim() })
      toast('Zone renamed')
    }
  }

  const removeZone = async (z) => {
    const count = await db.items.where('zoneId').equals(z.id).count()
    if (!window.confirm(`Delete zone “${z.name}”?${count ? `\n${count} item(s) will move to Pantry.` : ''}`)) return
    const shelvesHere = await db.shelves.where('zoneId').equals(z.id).toArray()
    await db.items.where('zoneId').equals(z.id).modify({ zoneId: 'pantry' })
    await db.shelves.where('zoneId').equals(z.id).delete()
    await db.zones.delete(z.id)
    // tombstone so a later Gist sync can't resurrect the zone/shelves
    await db.tombstones.bulkAdd([
      { id: z.id, coll: 'zones', at: Date.now() },
      ...shelvesHere.map((s) => ({ id: s.id, coll: 'shelves', at: Date.now() })),
    ])
    toast('Zone removed')
  }

  const addShelf = async () => {
    const name = newShelf.trim()
    if (!name || !shelfFor) return
    await db.shelves.add({ id: uid(), zoneId: shelfFor, name, order: shelves.length })
    setNewShelf('')
    toast(`Shelf “${name}” added`)
  }

  const removeShelf = async (s) => {
    await db.shelves.delete(s.id)
    // shelfId is not an indexed key — filter instead of where()
    await db.items.filter((i) => i.shelfId === s.id).modify({ shelfId: null })
    await db.tombstones.put({ id: s.id, coll: 'shelves', at: Date.now() })
    toast('Shelf removed')
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-2.5">
        <h2 className="font-bold">Storage zones</h2>
        <p className="text-[11px] text-ink/50">Add rooms, rename the defaults, or delete custom ones. Sub-shelves (e.g. “Fridge Door”, “Crisper Drawer”) appear in item forms & the board view.</p>
        {zones.map((z) => {
          const zs = shelves.filter((s) => s.zoneId === z.id)
          const preset = !['fridge', 'freezer', 'pantry', 'rack', 'counter'].includes(z.id)
          return (
            <div key={z.id} className="rounded-xl border border-creamdark p-2.5">
              <div className="flex items-center gap-2">
                <FolderIcon />
                <span className="font-semibold text-sm flex-1">{z.name}</span>
                <button className="text-xs font-bold text-terra-600" onClick={() => renameZone(z)}>Rename</button>
                <button className="text-xs font-bold text-ink/40" onClick={() => setShelfFor(shelfFor === z.id ? null : z.id)}>
                  {shelfFor === z.id ? 'Hide shelves' : `Shelves (${zs.length})`}
                </button>
                {preset ? null : (
                  <button className="text-xs font-bold text-red-500" onClick={() => removeZone(z)}>Delete</button>
                )}
              </div>
              {shelfFor === z.id && (
                <div className="mt-2 pl-6 space-y-1">
                  {zs.map((s) => (
                    <div key={s.id} className="flex items-center gap-2 text-sm">
                      <span className="text-ink/50">{s.name}</span>
                      <button className="ml-auto text-xs text-red-500 font-bold" onClick={() => removeShelf(s)}>remove</button>
                    </div>
                  ))}
                  <div className="flex gap-1.5 pt-1">
                    <input className="field" placeholder="e.g. Fridge Door" value={newShelf} onChange={(e) => setNewShelf(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addShelf()} />
                    <button className="btn-soft px-3" onClick={addShelf}><Plus size={14} /></button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <div className="flex gap-1.5">
          <input className="field" placeholder="New zone — e.g. Garage, Larder" value={newZone} onChange={(e) => setNewZone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addZone()} />
          <button className="btn-primary px-4" onClick={addZone}><Plus size={15} /></button>
        </div>
      </div>
    </div>
  )
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-terra-500">
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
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
      <div>
        <h2 className="font-bold">Default view</h2>
        <p className="text-[11px] text-ink/50 mb-2">Used on the Stock tab.</p>
        <div className="flex gap-1.5">
          {[['grid', 'Icon grid'], ['list', 'Compact list'], ['board', 'Zone board']].map(([v, label]) => (
            <button key={v} className={s.view === v ? 'chip-on' : 'chip-off'} onClick={() => setSettings({ view: v })}>
              {label}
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

  const clearDemo = async () => {
    if (!window.confirm('Remove demo data? This clears ALL items, catalog products and the shopping list.')) return
    await clearDemoData()
    await setSettings({ seeded: false })
    toast('Demo data cleared')
  }

  const wipeAll = async () => {
    if (!window.confirm('Delete EVERYTHING (items, catalog, list, zones, settings)? Consider exporting a JSON backup first.')) return
    try {
      await indexedDB.deleteDatabase('PantryDB')
      toast('All data deleted — reload the app')
      setTimeout(() => window.location.reload(), 1200)
    } catch (e) {
      toast(`Could not wipe: ${e.message}`)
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
        <button className="btn-danger text-xs" onClick={clearDemo}>
          <Trash2 size={13} /> Clear demo data
        </button>
      </section>
      <section className="card p-4 space-y-2 border-red-200">
        <h2 className="font-bold flex items-center gap-2 text-red-600">
          <X size={15} /> Danger zone
        </h2>
        <p className="text-[11px] text-ink/50">Wipe the entire local database on this device.</p>
        <button className="btn-danger text-xs" onClick={wipeAll}>
          <Trash2 size={13} /> Delete all local data
        </button>
      </section>
      <p className="text-[11px] text-ink/45 leading-relaxed px-1">
        Your data lives in this browser's IndexedDB. Use JSON export (Sync & Backup) or Gist sync to keep a backup or move
        to a new phone.
      </p>
    </div>
  )
}
