import { describe, expect, it } from 'vitest'
import { ingredientKey, parseIngredient, resolveAisle } from './ingredients'
import { formatAmounts, formatQuantity, sumAmounts } from './quantity'
import type { AisleRule } from './database.types'

/**
 * Every string in the first block is an ingredient line taken verbatim from
 * the design mockup. If the parser can't handle the data the design was drawn
 * with, nothing downstream works.
 */
describe('parseIngredient — lines from the mockup', () => {
  const cases: Array<[string, { quantity: number | null; unit: string | null; item: string }]> = [
    ['4 salmon fillets', { quantity: 4, unit: null, item: 'salmon fillets' }],
    ['3 tbsp butter, melted', { quantity: 3, unit: 'tbsp', item: 'butter' }],
    ['2 tbsp honey (est.)', { quantity: 2, unit: 'tbsp', item: 'honey' }],
    ['1 tsp red pepper flakes', { quantity: 1, unit: 'tsp', item: 'red pepper flakes' }],
    ['1 lb chicken breast', { quantity: 1, unit: 'lb', item: 'chicken breast' }],
    ['1 cup orzo', { quantity: 1, unit: 'cup', item: 'orzo' }],
    ['2 lemons', { quantity: 2, unit: null, item: 'lemons' }],
    ['4 cups chicken broth', { quantity: 4, unit: 'cup', item: 'chicken broth' }],
    ['1 lb ground beef', { quantity: 1, unit: 'lb', item: 'ground beef' }],
    ['8 oz noodles', { quantity: 8, unit: 'oz', item: 'noodles' }],
    ['Half cup soy sauce', { quantity: 0.5, unit: 'cup', item: 'soy sauce' }],
    ['Quarter cup brown sugar', { quantity: 0.25, unit: 'cup', item: 'brown sugar' }],
    ['2 lb chicken breast', { quantity: 2, unit: 'lb', item: 'chicken breast' }],
    ['2 heads broccoli', { quantity: 2, unit: 'head', item: 'broccoli' }],
    ['8 oz sharp cheddar', { quantity: 8, unit: 'oz', item: 'sharp cheddar' }],
    ['1 cup rice', { quantity: 1, unit: 'cup', item: 'rice' }],
    ['Fresh ginger, 1 cup sliced', { quantity: 1, unit: 'cup', item: 'Fresh ginger' }],
    ['1 cup sugar', { quantity: 1, unit: 'cup', item: 'sugar' }],
    ['Sparkling water', { quantity: null, unit: null, item: 'Sparkling water' }],
    ['Lime', { quantity: null, unit: null, item: 'Lime' }],
    ['2 lb chicken thighs', { quantity: 2, unit: 'lb', item: 'chicken thighs' }],
    ['8 oz cheddar (est.)', { quantity: 8, unit: 'oz', item: 'cheddar' }],
  ]

  for (const [input, expected] of cases) {
    it(`parses "${input}"`, () => {
      const parsed = parseIngredient(input)
      if (expected.quantity === null) expect(parsed.quantity).toBeNull()
      else expect(parsed.quantity).toBeCloseTo(expected.quantity, 5)
      expect(parsed.unit).toBe(expected.unit)
      expect(parsed.item).toBe(expected.item)
      // The recipe screen renders raw_text, so it must survive untouched.
      expect(parsed.raw).toBe(input)
    })
  }

  it('handles a null quantity without NaN comparisons', () => {
    expect(parseIngredient('Sparkling water').quantity).toBeNull()
    expect(parseIngredient('Lime').quantity).toBeNull()
  })

  it('flags estimates and strips the marker from the item', () => {
    expect(parseIngredient('2 tbsp honey (est.)').isEstimate).toBe(true)
    expect(parseIngredient('8 oz cheddar (est.)').item).toBe('cheddar')
    expect(parseIngredient('1 cup rice').isEstimate).toBe(false)
  })
})

describe('parseIngredient — awkward input', () => {
  it('reads fractions in every common spelling', () => {
    expect(parseIngredient('1/2 cup milk').quantity).toBeCloseTo(0.5)
    expect(parseIngredient('1 1/2 cups flour').quantity).toBeCloseTo(1.5)
    expect(parseIngredient('½ cup milk').quantity).toBeCloseTo(0.5)
    expect(parseIngredient('1½ cups flour').quantity).toBeCloseTo(1.5)
    expect(parseIngredient('0.75 lb beef').quantity).toBeCloseTo(0.75)
  })

  it('takes the upper bound of a range, so you buy enough', () => {
    expect(parseIngredient('2-3 cloves garlic').quantity).toBe(3)
    expect(parseIngredient('1 to 2 lemons').quantity).toBe(2)
  })

  it('treats an article as one only when a unit follows', () => {
    expect(parseIngredient('a pinch of salt')).toMatchObject({ quantity: 1, unit: 'pinch', item: 'salt' })
    expect(parseIngredient('an apple').quantity).toBeNull()
  })

  it('keeps a trailing unit word as the item rather than emptying it', () => {
    const parsed = parseIngredient('2 cloves')
    expect(parsed.quantity).toBe(2)
    expect(parsed.item).toBe('cloves')
  })

  it('never divides by zero', () => {
    expect(parseIngredient('1/0 cup milk').quantity).toBeNull()
  })

  it('drops prep notes and bracketed asides from the item', () => {
    expect(parseIngredient('1 onion, finely diced').item).toBe('onion')
    expect(parseIngredient('2 cups spinach (packed)').item).toBe('spinach')
  })
})

describe('ingredientKey', () => {
  it('merges plurals, case and leading adjectives', () => {
    expect(ingredientKey('Lemons')).toBe(ingredientKey('lemon'))
    expect(ingredientKey('Fresh ginger')).toBe(ingredientKey('ginger'))
    expect(ingredientKey('sharp cheddar')).toBe(ingredientKey('Cheddar'))
    expect(ingredientKey('2 heads broccoli'.replace('2 heads ', ''))).toBe('broccoli')
  })

  it('keeps genuinely different items apart', () => {
    expect(ingredientKey('chicken broth')).not.toBe(ingredientKey('chicken breast'))
    expect(ingredientKey('brown sugar')).not.toBe(ingredientKey('sugar'))
  })

  it('does not mangle words that merely end in s', () => {
    expect(ingredientKey('molasses')).toBe('molasses')
    expect(ingredientKey('asparagus')).toBe('asparagus')
  })
})

describe('quantity arithmetic', () => {
  it('sums amounts sharing a unit', () => {
    expect(formatAmounts(sumAmounts([
      { quantity: 1, unit: 'cup' },
      { quantity: 1, unit: 'cup' },
    ]))).toBe('2 cups')
  })

  it('converts within a family and reports the largest sensible unit', () => {
    // 1 cup + 16 tbsp = 96 tsp = 2 cups
    expect(formatAmounts(sumAmounts([
      { quantity: 1, unit: 'cup' },
      { quantity: 16, unit: 'tbsp' },
    ]))).toBe('2 cups')

    // 8 oz + 8 oz = 1 lb
    expect(formatAmounts(sumAmounts([
      { quantity: 8, unit: 'oz' },
      { quantity: 8, unit: 'oz' },
    ]))).toBe('1 lb')
  })

  it('refuses to mix measurement systems', () => {
    const summed = sumAmounts([
      { quantity: 1, unit: 'cup' },
      { quantity: 200, unit: 'ml' },
    ])
    expect(summed).toHaveLength(2)
  })

  it('keeps countables separate from volumes', () => {
    expect(formatAmounts(sumAmounts([
      { quantity: 2, unit: 'clove' },
      { quantity: 1, unit: 'cup' },
    ]))).toContain('2 cloves')
  })

  it('keeps an unknown unit rather than dropping the amount', () => {
    const summed = sumAmounts([{ quantity: 3, unit: 'glugs' }])
    expect(summed).toEqual([{ quantity: 3, unit: 'glugs' }])
  })

  it('renders fractions the way a recipe would', () => {
    expect(formatQuantity(0.5)).toBe('½')
    expect(formatQuantity(1.5)).toBe('1½')
    expect(formatQuantity(0.25)).toBe('¼')
    expect(formatQuantity(2)).toBe('2')
    expect(formatQuantity(1 / 3)).toBe('⅓')
  })
})

describe('resolveAisle', () => {
  const rules: AisleRule[] = [
    { id: '1', user_id: null, term: 'chicken', aisle: 'Meat + seafood', created_at: '' },
    { id: '2', user_id: null, term: 'chicken broth', aisle: 'Pantry + other', created_at: '' },
    { id: '3', user_id: null, term: 'butter', aisle: 'Dairy', created_at: '' },
    { id: '4', user_id: null, term: 'broccoli', aisle: 'Produce', created_at: '' },
  ]

  it('lets the longer, more specific term win', () => {
    expect(resolveAisle('chicken broth', rules)).toBe('Pantry + other')
    expect(resolveAisle('chicken breast', rules)).toBe('Meat + seafood')
  })

  it('falls back when nothing matches', () => {
    expect(resolveAisle('sparkling water', rules)).toBe('Pantry + other')
  })

  it('prefers a personal rule over a global one of the same length', () => {
    const withOverride: AisleRule[] = [
      ...rules,
      { id: '5', user_id: 'me', term: 'butter', aisle: 'Frozen', created_at: '' },
    ]
    expect(resolveAisle('butter', withOverride)).toBe('Frozen')
  })
})
