// Dual AI provider layer: local LLM — Brilliance/Radiance, OpenAI-compatible —
// + Google AI Studio (Gemini). All keys/endpoints live in local IndexedDB
// settings — nothing is hardcoded or committed.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

async function fetchWithTimeout(url, opts = {}, ms = 30000) {
  // AbortController actually cancels the in-flight request; the old
  // Promise.race only stopped *waiting* — the fetch (and its socket) kept
  // running in the background after the timeout fired.
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  let res
  try {
    res = await fetch(url, { ...opts, signal: ctrl.signal })
  } catch (e) {
    if (ctrl.signal.aborted) throw new Error(`Timed out after ${Math.round(ms / 1000)}s`)
    throw e
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    let detail = ''
    try {
      const j = await res.json()
      detail = j.error?.message || j.message || JSON.stringify(j).slice(0, 200)
    } catch {
      detail = await res.text().catch(() => '') || res.statusText
    }
    throw new Error(`HTTP ${res.status}: ${detail}`)
  }
  return res
}

// ─────────────────────── Local LLM (OpenAI-compatible) ───────────────────────

function lmHeaders(key) {
  const h = { 'Content-Type': 'application/json' }
  if (key) h.Authorization = `Bearer ${key}`
  return h
}

function cleanBaseUrl(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '')
}

export async function lmListModels(cfg) {
  const base = cleanBaseUrl(cfg.baseUrl)
  if (!base) throw new Error('No local LLM base URL configured')
  const res = await fetchWithTimeout(`${base}/models`, { headers: lmHeaders(cfg.key) }, 8000)
  const j = await res.json()
  return (j.data || []).map((m) => m.id)
}

export async function lmChat(cfg, { model, messages, temperature = 0.4, maxTokens }) {
  const base = cleanBaseUrl(cfg.baseUrl)
  const body = { model, messages, temperature }
  if (maxTokens) body.max_tokens = maxTokens
  const res = await fetchWithTimeout(
    `${base}/chat/completions`,
    { method: 'POST', headers: lmHeaders(cfg.key), body: JSON.stringify(body) },
    120000
  )
  const j = await res.json()
  const text = j.choices?.[0]?.message?.content
  if (!text) {
    // Reasoning models (e.g. Brilliance/Radiance) spend tokens on hidden
    // reasoning first; a hard token cap can leave `content` empty.
    const finish = j.choices?.[0]?.finish_reason
    throw new Error(
      finish === 'length'
        ? 'The local LLM ran out of tokens while thinking and gave no answer. Try again, or pick a smaller/non-reasoning model.'
        : 'Empty response from the local LLM'
    )
  }
  return text
}

export async function lmVision(cfg, { model, image, prompt }) {
  const messages = [
    {
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: image } },
      ],
    },
  ]
  return lmChat(cfg, { model, messages, temperature: 0.2 })
}

// ─────────────────────────── Google AI Studio (Gemini) ───────────────────────────

export async function geminiListModels(apiKey) {
  if (!apiKey) throw new Error('No Gemini API key configured')
  const res = await fetchWithTimeout(`${GEMINI_BASE}/models?key=${encodeURIComponent(apiKey)}`, {}, 10000)
  const j = await res.json()
  return (j.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
}

export async function geminiChat(cfg, { model, contents, grounding = false, temperature = 0.4 }) {
  if (!cfg.apiKey) throw new Error('No Gemini API key configured')
  const body = {
    contents,
    generationConfig: { temperature },
  }
  if (grounding) body.tools = [{ google_search_retrieval: {} }]
  const res = await fetchWithTimeout(
    `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    120000
  )
  const j = await res.json()
  const parts = j.candidates?.[0]?.content?.parts || []
  const text = parts.map((p) => p.text || '').join('')
  if (!text) {
    const reason = j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason
    throw new Error(`Gemini returned no text${reason ? ` (${reason})` : ''}`)
  }
  return text
}

// ─────────────────────────── Connection tests ───────────────────────────

export async function testLm(cfg) {
  try {
    const models = await lmListModels(cfg)
    return { ok: true, provider: 'lm', models }
  } catch (e) {
    return { ok: false, provider: 'lm', error: friendlyError(e) }
  }
}

export async function testGemini(cfg) {
  try {
    const models = await geminiListModels(cfg.apiKey)
    return { ok: true, provider: 'gemini', models }
  } catch (e) {
    return { ok: false, provider: 'gemini', error: friendlyError(e) }
  }
}

export function friendlyError(e) {
  const msg = e?.message || String(e)
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
    return 'Network unreachable. Check the base URL, that the server is running, CORS, and (on HTTPS sites) mixed-content rules.'
  }
  if (/CORS/i.test(msg))
    return 'Blocked by CORS. The Radiance/Brilliance server allows cross-origin requests by default; otherwise serve the app through the LAN server (npm run lan), which proxies /v1 same-origin.'
  return msg
}

// ─────────────────────────── Smart routing with fallback ───────────────────────────

export function isLmConfigured(settings) {
  return Boolean(settings?.ai?.lm?.baseUrl)
}
export function isGeminiConfigured(settings) {
  return Boolean(settings?.ai?.gemini?.apiKey)
}

/**
 * Provider order for a task: the configured primary first, the other as fallback.
 * Unconfigured providers are skipped.
 */
export function providerOrder(settings, task) {
  const primary = settings?.ai?.routing?.[task] || 'gemini'
  const order = primary === 'lm' ? ['lm', 'gemini'] : ['gemini', 'lm']
  return order.filter((p) => (p === 'lm' ? isLmConfigured(settings) : isGeminiConfigured(settings)))
}

export function noProviderError() {
  return new Error(
    'No AI provider configured. Add a Gemini API key (Settings → AI) or connect the local LLM server (Brilliance/Radiance).'
  )
}

/** Fallback metadata for a call that succeeded after earlier providers failed. */
const fallbackInfo = (failures) =>
  failures.length
    ? { fellBackFrom: failures[0].id, fellBackError: friendlyError(failures[0].error) }
    : {}

/**
 * Run a text task with automatic fallback across providers.
 * @returns {Promise<{text: string, provider: 'lm'|'gemini', fellBackFrom?, fellBackError?}>}
 * fellBackFrom/fellBackError are set when the primary provider failed and a
 * later one answered, so the UI can tell the user instead of failing silently.
 */
export async function callText(settings, task, { messages, grounding = false }) {
  const order = providerOrder(settings, task)
  if (!order.length) throw noProviderError()
  const failures = []
  for (const p of order) {
    try {
      if (p === 'lm') {
        const model = settings.ai.lm.chatModel
        if (!model) throw new Error('No chat model selected for the local LLM')
        const text = await lmChat(settings.ai.lm, { model, messages })
        return { text, provider: 'lm', ...fallbackInfo(failures) }
      }
      const model = settings.ai.gemini.customModel || settings.ai.gemini.model
      const contents = [
        {
          role: 'user',
          parts: messages.map((m) => ({ text: m.content })),
        },
      ]
      const text = await geminiChat(settings.ai.gemini, { model, contents, grounding })
      return { text, provider: 'gemini', ...fallbackInfo(failures) }
    } catch (e) {
      failures.push({ id: p, error: e })
    }
  }
  throw new Error(`All providers failed. Last error: ${friendlyError(failures[failures.length - 1]?.error)}`)
}

/**
 * Run a vision task with automatic fallback.
 * Grounding (Google Search) is only applied to Gemini calls.
 */
export async function callVision(settings, task, { image, prompt, grounding = false }) {
  const order = providerOrder(settings, task)
  if (!order.length) throw noProviderError()
  const failures = []
  for (const p of order) {
    try {
      if (p === 'lm') {
        const model = settings.ai.lm.visionModel
        if (!model) throw new Error('No vision model selected for the local LLM')
        const text = await lmVision(settings.ai.lm, { model, image, prompt })
        return { text, provider: 'lm', ...fallbackInfo(failures) }
      }
      const model = settings.ai.gemini.customModel || settings.ai.gemini.model
      const contents = [
        {
          role: 'user',
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: image.split(',')[1] } },
          ],
        },
      ]
      // Free-tier keys often carry no Google Search grounding quota
      // (RESOURCE_EXHAUSTED on every model). Degrade to a plain vision
      // call instead of failing the task, and report what actually ran.
      let grounded = false
      let text
      if (grounding) {
        try {
          text = await geminiChat(settings.ai.gemini, { model, contents, grounding: true })
          grounded = true
        } catch {
          text = await geminiChat(settings.ai.gemini, { model, contents, grounding: false })
        }
      } else {
        text = await geminiChat(settings.ai.gemini, { model, contents, grounding })
      }
      return { text, provider: 'gemini', grounded, ...fallbackInfo(failures) }
    } catch (e) {
      failures.push({ id: p, error: e })
    }
  }
  throw new Error(`All vision providers failed. Last error: ${friendlyError(failures[failures.length - 1]?.error)}`)
}

/** Extract the first JSON object from an LLM reply (handles code fences & chatter). */
export function parseJsonLoose(text) {
  if (!text) return null
  let t = String(text).trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(t.slice(start, end + 1))
  } catch {
    // try trimming trailing commas
    try {
      return JSON.parse(t.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1'))
    } catch {
      return null
    }
  }
}

/** Human-readable provider name for user-facing messages. */
export const providerName = (id) => (id === 'lm' ? 'Local LLM' : id === 'gemini' ? 'Gemini' : String(id || ''))

/**
 * Turn a provider failure into an actionable hint. The three classic traps:
 *  - a phone/other device with a 127.0.0.1 base URL (points at the wrong machine)
 *  - an HTTPS page (GitHub Pages) calling an http:// server (mixed content)
 *  - no model selected for the local provider in this browser
 */
export function fallbackHint(err) {
  const m = String(err?.message || err || '')
  if (/No chat model selected|No vision model selected/i.test(m))
    return 'Pick a model under Settings → AI & Connection → Local LLM, then press Save.'
  if (/Network unreachable|Failed to fetch|Load failed/i.test(m)) {
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    if (/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(host))
      return 'The local LLM server could not be reached — is Brilliance (Radiance) running on this PC?'
    return 'The local LLM could not be reached from this device. On a phone or another PC, the base URL must be this page\'s address (Settings → Local LLM → "Use this page\'s address"): 127.0.0.1 only works on the PC itself, and HTTPS pages cannot call http:// servers.'
  }
  return m
}
