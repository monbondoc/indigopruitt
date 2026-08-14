/**
 * Ingredient text -> structured amount + item.
 *
 * Marie types ingredients the way she'd write them on a card ("Half cup soy
 * sauce", "3 tbsp butter, melted"). The recipe screen always shows exactly
 * what she typed — `raw_text` is never rewritten. The parse below exists only
 * so the grocery list can merge and total things, so a wrong guess degrades to
 * "listed separately", never to a corrupted recipe.
 */

import { canonicalUnit } from './quantity'
import { DEFAULT_AISLE, type Aisle, type AisleRule } from './database.types'

export interface ParsedIngredient {
  raw: string
  quantity: number | null
  unit: string | null
  item: string
  isEstimate: boolean
}

const ESTIMATE_RE = /\(\s*est\.?\s*\)|\(\s*estimated?\s*\)|\(\s*approx\.?\s*\)/i

const VULGAR_VALUES: Record<string, number> = {
  '¼': 0.25, '½': 0.5, '¾': 0.75,
  '⅐': 1 / 7, '⅑': 1 / 9, '⅒': 0.1,
  '⅓': 1 / 3, '⅔': 2 / 3,
  '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8,
  '⅙': 1 / 6, '⅚': 5 / 6,
  '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875,
}

const WORD_NUMBERS: Record<string, number> = {
  half: 0.5, quarter: 0.25, third: 1 / 3, dozen: 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
}

const VULGAR_CLASS = '[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]'
const NUM_ATOM = String.raw`\d+\s*\/\s*\d+|\d*\.\d+|\d+|${VULGAR_CLASS}`
const NUM_COMPOUND = String.raw`(?:\d+\s*${VULGAR_CLASS}|\d+\s+\d+\s*\/\s*\d+|${NUM_ATOM})`
const NUM_RANGE = String.raw`${NUM_COMPOUND}(?:\s*(?:-|–|—|\bto\b)\s*${NUM_COMPOUND})?`

const LEADING_NUM_RE = new RegExp(String.raw`^\s*(${NUM_RANGE})\s*(.*)$`, 'i')
// Used when the amount is buried mid-line, e.g. "Fresh ginger, 1 cup sliced".
const EMBEDDED_NUM_RE = new RegExp(String.raw`(^|[\s,(])(${NUM_RANGE})\s+([a-z]+\.?)\b`, 'i')

/** Parses "1 1/2", "½", "1½", "2-3", "0.75" into a number. Ranges take the upper bound. */
function parseNumeric(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  // "2 to 3" / "2-3": buy for the larger amount.
  const rangeParts = trimmed.split(/\s*(?:-|–|—|\bto\b)\s*/i).filter(Boolean)
  if (rangeParts.length > 1) {
    const upper = parseNumeric(rangeParts[rangeParts.length - 1])
    if (upper !== null) return upper
  }

  // "1½"
  const mixedVulgar = trimmed.match(new RegExp(String.raw`^(\d+)\s*(${VULGAR_CLASS})$`))
  if (mixedVulgar) return Number(mixedVulgar[1]) + VULGAR_VALUES[mixedVulgar[2]]

  // "1 1/2"
  const mixedFraction = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/)
  if (mixedFraction) {
    const denominator = Number(mixedFraction[3])
    if (denominator === 0) return null
    return Number(mixedFraction[1]) + Number(mixedFraction[2]) / denominator
  }

  // "1/2"
  const fraction = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (fraction) {
    const denominator = Number(fraction[2])
    return denominator === 0 ? null : Number(fraction[1]) / denominator
  }

  if (trimmed.length === 1 && trimmed in VULGAR_VALUES) return VULGAR_VALUES[trimmed]

  const decimal = Number(trimmed)
  return Number.isFinite(decimal) && decimal > 0 ? decimal : null
}

/** Prep notes live after the comma and inside brackets; neither identifies the item. */
function stripPrepNotes(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .split(',')[0]
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseIngredient(raw: string): ParsedIngredient {
  const isEstimate = ESTIMATE_RE.test(raw)
  let working = raw.replace(ESTIMATE_RE, ' ').replace(/\s+/g, ' ').trim()

  let quantity: number | null = null
  let unit: string | null = null

  // 1. A leading word number: "Half cup soy sauce".
  const firstWord = working.split(/\s+/)[0]?.toLowerCase().replace(/[.,]$/, '') ?? ''
  if (firstWord in WORD_NUMBERS) {
    quantity = WORD_NUMBERS[firstWord]
    working = working.slice(firstWord.length).trim()
  } else if (firstWord === 'a' || firstWord === 'an') {
    // Only treat the article as "1" when a real unit follows, so "an apple"
    // stays uncounted but "a pinch of salt" becomes 1 pinch.
    const next = working.split(/\s+/)[1]
    if (next && canonicalUnit(next)) {
      quantity = 1
      working = working.slice(firstWord.length).trim()
    }
  }

  // 2. A leading numeral: "2 tbsp honey".
  if (quantity === null) {
    const leading = working.match(LEADING_NUM_RE)
    if (leading) {
      const value = parseNumeric(leading[1])
      if (value !== null) {
        quantity = value
        working = leading[2].trim()
      }
    }
  }

  // 3. A unit immediately after the amount.
  if (quantity !== null) {
    const tokens = working.split(/\s+/)
    if (tokens.length > 0) {
      const resolved = canonicalUnit(tokens[0])
      // A trailing unit token with nothing after it is the item itself
      // ("2 cloves" means cloves of garlic to a human, but on a list it is
      // better to keep the word than to end up with an empty item).
      if (resolved && tokens.length > 1) {
        unit = resolved
        working = tokens.slice(1).join(' ')
      }
    }
  }

  // 4. Nothing at the front — look for an amount buried in the line.
  if (quantity === null) {
    const embedded = working.match(EMBEDDED_NUM_RE)
    if (embedded) {
      const resolved = canonicalUnit(embedded[3])
      const value = parseNumeric(embedded[2])
      if (resolved && value !== null) {
        quantity = value
        unit = resolved
        working = (working.slice(0, embedded.index ?? 0) + ' ' + working.slice((embedded.index ?? 0) + embedded[0].length))
          .replace(/\s+/g, ' ')
          .trim()
      }
    }
  }

  const item = stripPrepNotes(working.replace(/^of\s+/i, '')) || stripPrepNotes(raw) || raw.trim()

  return { raw: raw.trim(), quantity, unit, item, isEstimate }
}

// ---------------------------------------------------------------------------
// Merge keys
// ---------------------------------------------------------------------------

/** Words that describe an item without changing what you buy. */
const LEADING_ADJECTIVES = new Set([
  'fresh', 'large', 'small', 'medium', 'ripe', 'whole', 'raw', 'cooked',
  'sharp', 'mild', 'organic', 'unsalted', 'salted', 'good', 'quality',
])

const PLURAL_EXCEPTIONS = new Set([
  'molasses', 'hummus', 'couscous', 'asparagus', 'watercress', 'greens',
  'oats', 'grits', 'swiss', 'bass',
])

function singularize(word: string): string {
  if (PLURAL_EXCEPTIONS.has(word)) return word
  if (/ies$/.test(word) && word.length > 4) return `${word.slice(0, -3)}y`
  if (/(ches|shes|xes|zes)$/.test(word)) return word.slice(0, -2)
  if (/(ss|us|is|os)$/.test(word)) return word
  if (/s$/.test(word) && word.length > 3) return word.slice(0, -1)
  return word
}

/**
 * The identity two ingredients must share to be one line on the grocery list.
 * "2 Fresh Lemons" and "1 lemon" both key to "lemon".
 */
export function ingredientKey(item: string): string {
  const words = stripPrepNotes(item)
    .toLowerCase()
    .replace(/[^a-z0-9\s+-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

  while (words.length > 1 && LEADING_ADJECTIVES.has(words[0])) words.shift()
  if (words.length === 0) return item.toLowerCase().trim()

  words[words.length - 1] = singularize(words[words.length - 1])
  return words.join(' ')
}

/** Title-cases the display label for a merged grocery line. */
export function displayLabel(item: string): string {
  const cleaned = stripPrepNotes(item)
  if (!cleaned) return item
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

// ---------------------------------------------------------------------------
// Aisle resolution
// ---------------------------------------------------------------------------

/**
 * Longest matching term wins, so "chicken broth" (Pantry) beats "chicken"
 * (Meat + seafood). A user's own rule beats a global rule of the same length.
 */
export function resolveAisle(itemText: string, rules: AisleRule[]): Aisle {
  const haystack = itemText.toLowerCase()
  let best: { aisle: string; length: number; userScoped: boolean } | null = null

  for (const rule of rules) {
    const term = rule.term.toLowerCase().trim()
    if (!term || !haystack.includes(term)) continue

    const userScoped = rule.user_id !== null
    const better =
      !best ||
      term.length > best.length ||
      (term.length === best.length && userScoped && !best.userScoped)

    if (better) best = { aisle: rule.aisle, length: term.length, userScoped }
  }

  return (best?.aisle as Aisle) ?? DEFAULT_AISLE
}
