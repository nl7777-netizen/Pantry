// AI Kitchen Assistant — meal ideas from current stock, prioritizing expiring-soon items.
import { callText, parseJsonLoose, friendlyError } from './providers.js'
import { freshness } from '../../utils/freshness.js'

const PROMPT = (stock, prefs, request, maxTime) => `You are a practical home-cooking assistant for an Australian household. Suggest 3 meal ideas using this household stock (JSON):
${JSON.stringify(stock, null, 1)}

Prioritize ingredients that are EXPIRING SOON or already flagged urgent.
Use Australian English spellings (yoghurt, prawns, capsicum, courgette) and metric units (g, kg, mL, L, °C). Favour ingredients common in Australian kitchens and products from Woolworths, Coles, Aldi or Tong Li.
Dietary preferences: ${prefs || 'none'}
Max cooking time: ${maxTime ? `under ${maxTime} minutes` : 'no limit'}
Special request: ${request || 'none'}

For each idea list the ingredients you need; mark "have": true if the household stock covers it, false if it must be bought.
Respond with ONLY a valid JSON object, no markdown:
{"ideas":[{"title":"","timeMin":15,"description":"","ingredients":[{"name":"","have":true}]}]}`

/** Build a compact stock summary for the prompt. */
export function stockSummary(items) {
  return items
    .filter((i) => i.qty > 0)
    .map((i) => {
      const f = freshness(i)
      return {
        name: i.name,
        qty: i.qty,
        unit: i.unit,
        zone: i.zoneId,
        urgency: f.state === 'expired' ? 'EXPIRED' : f.state === 'soon' ? `use soon (${f.days}d)` : 'ok',
      }
    })
}

/** Offline rule-based fallback so the assistant works with no AI configured. */
export function localIdeas(items) {
  // Match whole words (with simple s/es plurals). Plain substring matching
  // let 'egg' match "eggplant" and 'pea' match "peanut", inventing protein/veg
  // the household doesn't actually have.
  const words = (name) => String(name || '').toLowerCase().split(/[^a-z0-9]+/)
  const hasWord = (name, kw) => words(name).some((w) => w === kw || w === `${kw}s` || w === `${kw}es`)
  const have = (kw) => items.find((i) => i.qty > 0 && hasWord(i.name, kw))
  const ideas = []
  const protein = have('chicken') || have('beef') || have('pork') || have('fish') || have('salmon') || have('shrimp') || have('prawn') || have('egg')
  const veg = have('spinach') || have('tomato') || have('onion') || have('carrot') || have('pea') || have('cabbage') || have('lettuce') || have('pepper') || have('capsicum') || have('zucchini') || have('courgette') || have('broccoli') || have('mushroom')
  const carb = have('rice') || have('spaghetti') || have('pasta') || have('noodle') || have('bread') || have('potato') || have('lentil') || have('bean')
  const dairy = have('cheese') || have('yogurt') || have('yoghurt') || have('butter') || have('milk')
  const oil = have('oil')
  const garlic = have('garlic')

  const base = { oil: 'Cooking oil', garlic: 'Garlic', salt: 'Salt' }
  const missing = (names) => names.filter((n) => !items.some((i) => i.qty > 0 && hasWord(i.name, n.toLowerCase())))

  if (protein && carb) {
    ideas.push({
      title: `${protein.name} & ${veg ? veg.name.toLowerCase() : 'vegetable'} ${carb.name.toLowerCase()}`,
      timeMin: 25,
      description: `Sauté ${protein.name.toLowerCase()} with aromatics, then toss with ${carb.name.toLowerCase()}${veg ? ` and ${veg.name.toLowerCase()}` : ''}. Quick one-pan dinner.`,
      ingredients: [
        { name: protein.name, have: true },
        { name: carb.name, have: true },
        ...(veg ? [{ name: veg.name, have: true }] : []),
        ...missing(['garlic', 'oil', 'salt']).map((n) => ({ name: n, have: false })),
      ],
    })
  }
  if (dairy && carb) {
    ideas.push({
      title: `Cheesy ${carb.name.toLowerCase()} with ${dairy.name.toLowerCase()}`,
      timeMin: 20,
      description: `Cook ${carb.name.toLowerCase()} and melt ${dairy.name.toLowerCase()} through for a comfort-food quick meal.`,
      ingredients: [
        { name: carb.name, have: true },
        { name: dairy.name, have: true },
        ...missing(['butter', 'salt']).map((n) => ({ name: n, have: false })),
      ],
    })
  }
  if (veg && have('egg')) {
    ideas.push({
      title: 'Garden veggie scramble',
      timeMin: 12,
      description: `Whisk eggs with ${veg ? veg.name.toLowerCase() : 'whatever veg is fading'} and scramble fast in a hot pan.`,
      ingredients: [
        { name: 'Eggs', have: true },
        ...(veg ? [{ name: veg.name, have: true }] : []),
        ...missing(['butter', 'salt']).map((n) => ({ name: n, have: false })),
      ],
    })
  }
  if (!ideas.length) {
    ideas.push({
      title: 'Stock-up suggestion',
      timeMin: 0,
      description: 'Not enough ingredients detected for a full meal. Add a protein, a carb and a vegetable to unlock ideas — or connect an AI provider for smarter suggestions.',
      ingredients: [
        { name: 'Protein (chicken, eggs, fish…)', have: false },
        { name: 'Carb (rice, pasta, bread…)', have: false },
        { name: 'Vegetables', have: false },
      ],
    })
  }
  return { ideas, provider: 'local' }
}

/**
 * Generate meal ideas. Falls back to the local rule engine when no provider
 * is configured or every provider fails.
 */
export async function generateIdeas({ items, dietary, maxTime, request, settings, onStep = () => {} }) {
  const stock = stockSummary(items)
  onStep('thinking')
  try {
    const { text, provider, fellBackFrom, fellBackError } = await callText(settings, 'recipes', {
      messages: [{ role: 'user', content: PROMPT(stock, dietary, request, maxTime) }],
      grounding: false,
    })
    const obj = parseJsonLoose(text)
    const ideas = (obj?.ideas || [])
      .filter((i) => i.title)
      .map((i) => ({
        title: i.title,
        timeMin: Number(i.timeMin) || 0,
        description: i.description || '',
        ingredients: (i.ingredients || []).map((g) => ({ name: String(g.name || ''), have: Boolean(g.have) })),
      }))
    if (!ideas.length) throw new Error('No usable ideas in the AI response')
    onStep('done')
    return { ideas, provider, fellBackFrom, fellBackError }
  } catch (e) {
    onStep('fallback')
    const local = localIdeas(items)
    local.warning = friendlyError(e)
    return local
  }
}
