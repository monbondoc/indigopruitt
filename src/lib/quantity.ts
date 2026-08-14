/**
 * Quantity arithmetic for the grocery list.
 *
 * The mockup deduplicated ingredients by exact string and showed "2 recipes".
 * Real shopping needs the amounts added up, which means units have to be
 * comparable. Units are grouped into families; amounts inside a family are
 * converted to a base unit, summed, then rendered back in whichever unit reads
 * most naturally on a list.
 *
 * Families are deliberately NOT mixed across measurement systems — adding
 * grams to ounces produces numbers no one wants to read while shopping.
 */

export type UnitFamily = 'us-volume' | 'metric-volume' | 'us-weight' | 'metric-weight' | 'count'

interface UnitDef {
  canonical: string
  family: UnitFamily
  /** How many base units one of this unit is worth. */
  factor: number
  plural: string
}

/** Base units: tsp, ml, oz, g, and one-each for countables. */
const UNIT_DEFS: UnitDef[] = [
  { canonical: 'tsp', family: 'us-volume', factor: 1, plural: 'tsp' },
  { canonical: 'tbsp', family: 'us-volume', factor: 3, plural: 'tbsp' },
  { canonical: 'fl oz', family: 'us-volume', factor: 6, plural: 'fl oz' },
  { canonical: 'cup', family: 'us-volume', factor: 48, plural: 'cups' },
  { canonical: 'pint', family: 'us-volume', factor: 96, plural: 'pints' },
  { canonical: 'quart', family: 'us-volume', factor: 192, plural: 'quarts' },
  { canonical: 'gallon', family: 'us-volume', factor: 768, plural: 'gallons' },

  { canonical: 'ml', family: 'metric-volume', factor: 1, plural: 'ml' },
  { canonical: 'l', family: 'metric-volume', factor: 1000, plural: 'l' },

  { canonical: 'oz', family: 'us-weight', factor: 1, plural: 'oz' },
  { canonical: 'lb', family: 'us-weight', factor: 16, plural: 'lb' },

  { canonical: 'g', family: 'metric-weight', factor: 1, plural: 'g' },
  { canonical: 'kg', family: 'metric-weight', factor: 1000, plural: 'kg' },

  // Countable "units" — each stands alone and never converts into another.
  { canonical: 'clove', family: 'count', factor: 1, plural: 'cloves' },
  { canonical: 'can', family: 'count', factor: 1, plural: 'cans' },
  { canonical: 'jar', family: 'count', factor: 1, plural: 'jars' },
  { canonical: 'head', family: 'count', factor: 1, plural: 'heads' },
  { canonical: 'bunch', family: 'count', factor: 1, plural: 'bunches' },
  { canonical: 'pinch', family: 'count', factor: 1, plural: 'pinches' },
  { canonical: 'slice', family: 'count', factor: 1, plural: 'slices' },
  { canonical: 'stick', family: 'count', factor: 1, plural: 'sticks' },
  { canonical: 'package', family: 'count', factor: 1, plural: 'packages' },
  { canonical: 'sprig', family: 'count', factor: 1, plural: 'sprigs' },
  { canonical: 'stalk', family: 'count', factor: 1, plural: 'stalks' },
  { canonical: 'fillet', family: 'count', factor: 1, plural: 'fillets' },
  { canonical: 'breast', family: 'count', factor: 1, plural: 'breasts' },
  { canonical: 'thigh', family: 'count', factor: 1, plural: 'thighs' },
]

const BY_CANONICAL = new Map(UNIT_DEFS.map((u) => [u.canonical, u]))

/** Every spelling we accept, mapped to its canonical unit. */
const UNIT_ALIASES: Record<string, string> = {
  t: 'tsp', tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  tbs: 'tbsp', tbsp: 'tbsp', tbsps: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  c: 'cup', cup: 'cup', cups: 'cup',
  pt: 'pint', pint: 'pint', pints: 'pint',
  qt: 'quart', quart: 'quart', quarts: 'quart',
  gal: 'gallon', gallon: 'gallon', gallons: 'gallon',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  g: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  clove: 'clove', cloves: 'clove',
  can: 'can', cans: 'can',
  jar: 'jar', jars: 'jar',
  head: 'head', heads: 'head',
  bunch: 'bunch', bunches: 'bunch',
  pinch: 'pinch', pinches: 'pinch',
  slice: 'slice', slices: 'slice',
  stick: 'stick', sticks: 'stick',
  package: 'package', packages: 'package', pkg: 'package', pkgs: 'package',
  sprig: 'sprig', sprigs: 'sprig',
  stalk: 'stalk', stalks: 'stalk',
  fillet: 'fillet', fillets: 'fillet', filet: 'fillet', filets: 'fillet',
  breast: 'breast', breasts: 'breast',
  thigh: 'thigh', thighs: 'thigh',
}

export function canonicalUnit(token: string): string | null {
  return UNIT_ALIASES[token.toLowerCase().replace(/\.$/, '')] ?? null
}

export function isUnitToken(token: string): boolean {
  return canonicalUnit(token) !== null
}

function unitDef(canonical: string): UnitDef | null {
  return BY_CANONICAL.get(canonical) ?? null
}

export interface Amount {
  quantity: number
  /** null means an uncounted item ("Sparkling water"), not a quantity of 1. */
  unit: string | null
}

/** Bucket key for amounts written without any unit. Prefixed like the others. */
const EACH_KEY = 'each:'

interface Bucket {
  /** Running total, expressed in the family's base unit. */
  total: number
  family: UnitFamily | null
  unit: string | null
  /** Units the user actually wrote, so we can answer in their own words. */
  seen: Set<string>
}

/**
 * Sums a set of amounts, collapsing anything that shares a unit family.
 * Amounts with no unit collapse together; amounts whose unit we do not
 * recognise are kept under their own literal unit so nothing is silently lost.
 */
export function sumAmounts(amounts: Amount[]): Amount[] {
  const totals = new Map<string, Bucket>()

  function bucket(key: string, init: Omit<Bucket, 'seen'>): Bucket {
    const existing = totals.get(key)
    if (existing) return existing
    const created: Bucket = { ...init, seen: new Set<string>() }
    totals.set(key, created)
    return created
  }

  for (const amount of amounts) {
    if (amount.quantity <= 0 || !Number.isFinite(amount.quantity)) continue

    if (amount.unit === null) {
      bucket(EACH_KEY, { total: 0, family: null, unit: null }).total += amount.quantity
      continue
    }

    const def = unitDef(amount.unit)
    if (!def) {
      // Unknown unit: bucket it verbatim rather than guessing at a conversion.
      bucket(`raw:${amount.unit.toLowerCase()}`, {
        total: 0,
        family: null,
        unit: amount.unit,
      }).total += amount.quantity
      continue
    }

    // Countables never convert between each other, so key on the unit itself.
    const key = def.family === 'count' ? `count:${def.canonical}` : `family:${def.family}`
    const entry = bucket(key, { total: 0, family: def.family, unit: def.canonical })
    entry.total += amount.quantity * def.factor
    entry.seen.add(def.canonical)
  }

  const out: Amount[] = []
  for (const [key, entry] of totals) {
    if (key === EACH_KEY) {
      out.push({ quantity: entry.total, unit: null })
    } else if (entry.family && entry.family !== 'count') {
      out.push(renderInBestUnit(entry.total, entry.family, entry.seen))
    } else {
      out.push({ quantity: entry.total, unit: entry.unit })
    }
  }
  return out
}

/**
 * Units a shopping list reaches for on its own. Pints, quarts and gallons are
 * accepted as input and converted correctly, but only come back out if that is
 * what was written — a recipe says "2 cups", never "1 pint".
 */
const PREFERRED_UNITS: Record<UnitFamily, string[]> = {
  'us-volume': ['tsp', 'tbsp', 'cup'],
  'metric-volume': ['ml', 'l'],
  'us-weight': ['oz', 'lb'],
  'metric-weight': ['g', 'kg'],
  count: [],
}

/**
 * Picks the unit to answer in: the largest that leaves a whole number, else
 * the largest that still leaves a clean fraction — so half a cup stays
 * "½ cup" instead of turning into "8 tbsp".
 */
function renderInBestUnit(baseTotal: number, family: UnitFamily, seen: Set<string>): Amount {
  const allowed = new Set([...PREFERRED_UNITS[family], ...seen])
  const candidates = UNIT_DEFS
    .filter((u) => u.family === family && allowed.has(u.canonical))
    .sort((a, b) => b.factor - a.factor)

  if (candidates.length === 0) return { quantity: baseTotal, unit: null }

  for (const candidate of candidates) {
    if (baseTotal / candidate.factor >= 1) {
      return { quantity: baseTotal / candidate.factor, unit: candidate.canonical }
    }
  }
  for (const candidate of candidates) {
    if (baseTotal / candidate.factor >= 0.25) {
      return { quantity: baseTotal / candidate.factor, unit: candidate.canonical }
    }
  }

  const smallest = candidates[candidates.length - 1]
  return { quantity: baseTotal / smallest.factor, unit: smallest.canonical }
}

const VULGAR: Array<[number, string]> = [
  [0.125, '⅛'],
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.375, '⅜'],
  [0.5, '½'],
  [0.625, '⅝'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
  [0.875, '⅞'],
]

/** 1.5 -> "1½", 0.25 -> "¼", 2 -> "2", 1.37 -> "1.37" */
export function formatQuantity(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ''
  const rounded = Math.round(value * 1000) / 1000
  const whole = Math.floor(rounded)
  const frac = rounded - whole

  if (frac < 0.001) return String(whole)

  for (const [decimal, glyph] of VULGAR) {
    if (Math.abs(frac - decimal) < 0.02) {
      return whole > 0 ? `${whole}${glyph}` : glyph
    }
  }
  return String(Math.round(rounded * 100) / 100)
}

function pluralUnit(unit: string, quantity: number): string {
  const def = unitDef(unit)
  if (!def) return unit
  // "½ cup", not "½ cups" — only amounts above one take the plural.
  return quantity > 1 ? def.plural : def.canonical
}

/** Renders summed amounts as one shopping-list string, e.g. "1½ cups + 3 cloves". */
export function formatAmounts(amounts: Amount[]): string {
  return amounts
    .filter((a) => a.quantity > 0)
    .map((a) => {
      const qty = formatQuantity(a.quantity)
      if (!a.unit) return qty
      return `${qty} ${pluralUnit(a.unit, a.quantity)}`
    })
    .filter(Boolean)
    .join(' + ')
}
