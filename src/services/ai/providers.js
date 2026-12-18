// Dual AI provider layer: local LLM — Brilliance/Radiance, OpenAI-compatible —
// + Google AI Studio (Gemini). All keys/endpoints live in local IndexedDB
// settings — nothing is hardcoded or committed.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

const timeout = (ms) =>
  new Promise((_, rej) => setTimeout(() => rej(new Error(`Timed out after ${Math.round(ms / 1000)}s`)), ms))

async function fetchWithTimeout(url, opts = {}, ms = 30000) {
  const res = await Promise.race([fetch(url, opts), timeout(ms)])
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

/**
 * Run a text task with automatic fallback across providers.
 * @returns {Promise<{text: string, provider: 'lm'|'gemini'}>}
 */
export async function callText(settings, task, { messages, grounding = false }) {
  const order = providerOrder(settings, task)
  if (!order.length) throw noProviderError()
  let lastErr
  for (const p of order) {
    try {
      if (p === 'lm') {
        const model = settings.ai.lm.chatModel
        if (!model) throw new Error('No chat model selected for the local LLM')
        const text = await lmChat(settings.ai.lm, { model, messages })
        return { text, provider: 'lm' }
      }
      const model = settings.ai.gemini.customModel || settings.ai.gemini.model
      const contents = [
        {
          role: 'user',
          parts: messages.map((m) => ({ text: m.content })),
        },
      ]
      const text = await geminiChat(settings.ai.gemini, { model, contents, grounding })
      return { text, provider: 'gemini' }
    } catch (e) {
      lastErr = e
    }
  }
  throw new Error(`All providers failed. Last error: ${friendlyError(lastErr)}`)
}

/**
 * Run a vision task with automatic fallback.
 * Grounding (Google Search) is only applied to Gemini calls.
 */
export async function callVision(settings, task, { image, prompt, grounding = false }) {
  const order = providerOrder(settings, task)
  if (!order.length) throw noProviderError()
  let lastErr
  for (const p of order) {
    try {
      if (p === 'lm') {
        const model = settings.ai.lm.visionModel
        if (!model) throw new Error('No vision model selected for the local LLM')
        const text = await lmVision(settings.ai.lm, { model, image, prompt })
        return { text, provider: 'lm' }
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
      return { text, provider: 'gemini', grounded }
    } catch (e) {
      lastErr = e
    }
  }
  throw new Error(`All vision providers failed. Last error: ${friendlyError(lastErr)}`)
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
