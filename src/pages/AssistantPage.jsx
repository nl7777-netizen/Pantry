import React, { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChefHat, Sparkles, Loader2, Clock, Check, X, Plus } from 'lucide-react'
import { db } from '../db/db.js'
import { getSettings, setSettings } from '../db/db.js'
import { freshness } from '../utils/freshness.js'
import { generateIdeas } from '../services/ai/recipes.js'
import { providerName, fallbackHint } from '../services/ai/providers.js'
import { ensureShoppingEntry } from '../services/inventory.js'
import { useToast } from '../components/Toast.jsx'

const TIME_OPTIONS = [
  { v: 0, label: 'Any time' },
  { v: 15, label: '≤ 15 min' },
  { v: 20, label: '≤ 20 min' },
  { v: 30, label: '≤ 30 min' },
  { v: 45, label: '≤ 45 min' },
]

export default function AssistantPage() {
  const items = useLiveQuery(() => db.items.toArray(), []) || []
  const settings = useLiveQuery(() => getSettings(), [])
  // Settings arrive async (IndexedDB) — don't render the form until they do.
  // Otherwise the useState initializers run before the saved preferences
  // exist, and "Generate" would overwrite them with empty defaults.
  if (!settings) return <p className="text-sm text-ink/40 py-6 text-center">Loading…</p>
  return <AssistantForm settings={settings} items={items} />
}

function AssistantForm({ settings, items }) {
  const toast = useToast()
  const [dietary, setDietary] = useState(settings?.assistant?.dietary || '')
  const [maxTime, setMaxTime] = useState(settings?.assistant?.maxTime || 0)
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const inStock = items.filter((i) => i.qty > 0)
  const expiring = inStock.filter((i) => {
    const f = freshness(i)
    return f.state !== 'fresh'
  }).length

  const cook = async () => {
    setBusy(true)
    setResult(null)
    await setSettings({ assistant: { dietary, maxTime } })
    try {
      const res = await generateIdeas({ items: inStock, dietary, maxTime, request, settings })
      setResult(res)
      if (res.warning) toast(`AI unavailable — showing offline suggestions (${res.warning.slice(0, 80)}…)`, { timeout: 6000 })
      if (res.fellBackFrom) {
        const used = res.provider === 'gemini' ? 'Gemini' : 'Local AI'
        toast(`${providerName(res.fellBackFrom)} failed — ${used} answered instead. ${fallbackHint(res.fellBackError)}`, { timeout: 12000 })
      }
    } catch (e) {
      toast(`Could not generate ideas: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  const addMissing = async (idea) => {
    let n = 0
    for (const ing of idea.ingredients) {
      if (!ing.have && ing.name) {
        await ensureShoppingEntry({ name: ing.name, qty: 1, unit: 'pcs', auto: true })
        n++
      }
    }
    toast(n ? `${n} missing ingredient${n > 1 ? 's' : ''} added to shopping list` : 'Nothing missing — you have it all!')
  }

  const providerLabel =
    result?.provider === 'gemini' ? 'Gemini AI' : result?.provider === 'lm' ? 'Local AI' : 'Offline engine'

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
          <span className="w-9 h-9 rounded-2xl bg-terra-500 text-white flex items-center justify-center">
            <ChefHat size={19} />
          </span>
          What can I cook?
        </h1>
        <p className="text-sm text-ink/50 mt-1">
          {inStock.length} ingredients in stock · {expiring > 0 ? (
            <span className="text-amber-600 font-bold">{expiring} expiring soon — we'll prioritize them</span>
          ) : (
            'nothing urgent to use up'
          )}
        </p>
      </div>

      {/* Controls */}
      <div className="card p-3.5 space-y-3">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {TIME_OPTIONS.map((t) => (
            <button key={t.v} className={maxTime === t.v ? 'chip-on' : 'chip-off'} onClick={() => setMaxTime(t.v)}>
              <Clock size={12} /> {t.label}
            </button>
          ))}
        </div>
        <input
          className="field"
          placeholder="Dietary preferences — e.g. vegetarian, no dairy, halal…"
          value={dietary}
          onChange={(e) => setDietary(e.target.value)}
        />
        <textarea
          className="field"
          rows={2}
          placeholder='Custom request — e.g. "something quick with chicken and leftover veg"'
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
        <button className="btn-primary w-full" onClick={cook} disabled={busy || !inStock.length}>
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Thinking…
            </>
          ) : (
            <>
              <Sparkles size={16} /> Generate meal ideas
            </>
          )}
        </button>
        {!inStock.length && <p className="text-xs text-ink/45 text-center">Add some stock first — the assistant cooks from what you have.</p>}
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-3 animate-fadeup">
          <div className="flex items-center gap-2 text-xs font-bold text-ink/50">
            <Sparkles size={13} className="text-terra-500" />
            {result.ideas.length} ideas · {providerLabel}
          </div>
          {result.ideas.map((idea, idx) => {
            const missing = idea.ingredients.filter((i) => !i.have)
            return (
              <div key={idx} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold">{idea.title}</h3>
                    {idea.timeMin > 0 && (
                      <p className="text-[11px] font-bold text-terra-600 flex items-center gap-1 mt-0.5">
                        <Clock size={11} /> {idea.timeMin} min
                      </p>
                    )}
                  </div>
                  {missing.length > 0 && (
                    <button className="btn-soft px-2.5 py-1.5 text-[11px] shrink-0" onClick={() => addMissing(idea)}>
                      <Plus size={12} /> Add {missing.length} missing
                    </button>
                  )}
                </div>
                {idea.description && <p className="text-sm text-ink/60 mt-1.5 leading-relaxed">{idea.description}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {idea.ingredients.map((ing, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        ing.have ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                      }`}
                    >
                      {ing.have ? <Check size={11} /> : <X size={11} />}
                      {ing.name}
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Expiring-soon nudge */}
      {expiring > 0 && !result && (
        <div className="card p-3.5 bg-amber-50/70 border border-amber-200">
          <p className="text-sm text-amber-800 font-semibold flex items-center gap-2">
            <Clock size={15} className="shrink-0" />
            Tip: ask for “use up what's expiring” — the assistant prioritizes amber & red items automatically.
          </p>
        </div>
      )}
    </div>
  )
}
