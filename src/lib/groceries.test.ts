import { describe, expect, it } from 'vitest'
import { buildGroceryList, type BuildGroceryInput } from './groceries'
import { parseIngredient } from './ingredients'
import type { AisleRule, GroceryExtra, PantryItem, RecipeIngredient } from './database.types'

const rules: AisleRule[] = [
  { id: 'r1', user_id: null, term: 'broccoli', aisle: 'Produce', created_at: '' },
  { id: 'r2', user_id: null, term: 'lemon', aisle: 'Produce', created_at: '' },
  { id: 'r3', user_id: null, term: 'chicken', aisle: 'Meat + seafood', created_at: '' },
  { id: 'r4', user_id: null, term: 'chicken broth', aisle: 'Pantry + other', created_at: '' },
  { id: 'r5', user_id: null, term: 'butter', aisle: 'Dairy', created_at: '' },
  { id: 'r6', user_id: null, term: 'cheddar', aisle: 'Dairy', created_at: '' },
  { id: 'r7', user_id: null, term: 'rice', aisle: 'Pantry + other', created_at: '' },
  { id: 'r8', user_id: null, term: 'soy sauce', aisle: 'Pantry + other', created_at: '' },
]

/** Turns "2 lb chicken breast" into the row shape the DB would hold. */
function ingredient(recipeId: string, position: number, raw: string): RecipeIngredient {
  const parsed = parseIngredient(raw)
  return {
    id: `${recipeId}-${position}`,
    recipe_id: recipeId,
    user_id: 'u1',
    position,
    raw_text: parsed.raw,
    quantity: parsed.quantity,
    unit: parsed.unit,
    item: parsed.item,
    is_estimate: parsed.isEstimate,
    aisle: null,
  }
}

function build(overrides: Partial<BuildGroceryInput> = {}) {
  return buildGroceryList({
    plannedRecipes: [],
    ingredients: [],
    pantry: [],
    rules,
    extras: [],
    checkedKeys: new Set(),
    ...overrides,
  })
}

function findLine(list: ReturnType<typeof build>, label: string) {
  return list.sections.flatMap((s) => s.lines).find((l) => l.label.toLowerCase() === label)
}

describe('buildGroceryList', () => {
  it('is empty with nothing planned', () => {
    const list = build()
    expect(list.total).toBe(0)
    expect(list.sections).toHaveLength(0)
    expect(list.percent).toBe(0)
  })

  it('merges the same item across two recipes and totals the amount', () => {
    // Both bakes in the mockup call for broccoli and cheddar.
    const list = build({
      plannedRecipes: [
        { id: 'bake', name: 'Broccoli Cheddar Chicken Bake' },
        { id: 'crock', name: 'Crockpot Broccoli Cheddar Chicken and Rice' },
      ],
      ingredients: [
        ingredient('bake', 0, '2 heads broccoli'),
        ingredient('bake', 1, '8 oz sharp cheddar'),
        ingredient('crock', 0, '2 heads broccoli'),
        ingredient('crock', 1, '8 oz cheddar (est.)'),
      ],
    })

    const broccoli = findLine(list, 'broccoli')
    expect(broccoli?.amountLabel).toBe('4 heads')
    expect(broccoli?.recipeNames).toHaveLength(2)
    expect(broccoli?.aisle).toBe('Produce')

    // 8 oz + 8 oz collapses to a pound, and the estimate flag carries over.
    const cheddar = list.sections.flatMap((s) => s.lines).find((l) => l.key.includes('cheddar'))
    expect(cheddar?.amountLabel).toBe('1 lb')
    expect(cheddar?.hasEstimate).toBe(true)
    expect(cheddar?.aisle).toBe('Dairy')
  })

  it('ignores ingredients whose recipe is no longer on the plan', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Kept' }],
      ingredients: [
        ingredient('a', 0, '1 cup rice'),
        ingredient('ghost', 0, '2 lemons'),
      ],
    })
    expect(list.total).toBe(1)
    expect(findLine(list, 'lemons')).toBeUndefined()
  })

  it('files chicken broth in the pantry, not the meat aisle', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Orzo' }],
      ingredients: [
        ingredient('a', 0, '4 cups chicken broth'),
        ingredient('a', 1, '1 lb chicken breast'),
      ],
    })
    expect(findLine(list, 'chicken broth')?.aisle).toBe('Pantry + other')
    expect(findLine(list, 'chicken breast')?.aisle).toBe('Meat + seafood')
  })

  it('flags a planned item that is also low in the pantry, without duplicating it', () => {
    const pantry: PantryItem[] = [
      { id: 'p1', user_id: 'u1', name: 'Butter', is_low: true, aisle: null, updated_at: '', created_at: '' },
    ]
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Salmon' }],
      ingredients: [ingredient('a', 0, '3 tbsp butter, melted')],
      pantry,
    })

    expect(list.total).toBe(1)
    const butter = findLine(list, 'butter')
    expect(butter?.fromPantry).toBe(true)
    expect(butter?.aisle).toBe('Dairy')
  })

  it('adds a low pantry item no recipe asked for', () => {
    const pantry: PantryItem[] = [
      { id: 'p1', user_id: 'u1', name: 'Soy sauce', is_low: true, aisle: null, updated_at: '', created_at: '' },
      { id: 'p2', user_id: 'u1', name: 'Olive oil', is_low: false, aisle: null, updated_at: '', created_at: '' },
    ]
    const list = build({ pantry })

    expect(list.total).toBe(1)
    expect(findLine(list, 'soy sauce')?.fromPantry).toBe(true)
    // Stocked items stay off the list.
    expect(findLine(list, 'olive oil')).toBeUndefined()
  })

  it('includes hand-added extras in their chosen aisle', () => {
    const extras: GroceryExtra[] = [
      {
        id: 'e1', user_id: 'u1', week_start: '2026-08-10',
        name: 'Paper towels', aisle: 'Pantry + other', created_at: '',
      },
    ]
    const list = build({ extras })
    const line = findLine(list, 'paper towels')
    expect(line?.extraId).toBe('e1')
    expect(line?.aisle).toBe('Pantry + other')
  })

  it('counts ticked items and reports progress', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Orzo' }],
      ingredients: [
        ingredient('a', 0, '1 cup orzo'),
        ingredient('a', 1, '2 lemons'),
        ingredient('a', 2, '1 lb chicken breast'),
        ingredient('a', 3, '4 cups chicken broth'),
      ],
      checkedKeys: new Set(['lemon']),
    })

    expect(list.total).toBe(4)
    expect(list.done).toBe(1)
    expect(list.percent).toBe(25)
    expect(findLine(list, 'lemons')?.checked).toBe(true)
  })

  it('sorts unchecked items above checked ones so the list shortens as you shop', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Bake' }],
      ingredients: [
        ingredient('a', 0, '2 heads broccoli'),
        ingredient('a', 1, '2 lemons'),
      ],
      checkedKeys: new Set(['broccoli']),
    })

    const produce = list.sections.find((s) => s.aisle === 'Produce')
    expect(produce?.lines.map((l) => l.checked)).toEqual([false, true])
  })

  it('orders sections the way a shop is walked', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Bake' }],
      ingredients: [
        ingredient('a', 0, '1 cup rice'),
        ingredient('a', 1, '8 oz cheddar'),
        ingredient('a', 2, '2 heads broccoli'),
        ingredient('a', 3, '1 lb chicken breast'),
      ],
    })

    expect(list.sections.map((s) => s.aisle)).toEqual([
      'Produce',
      'Meat + seafood',
      'Dairy',
      'Pantry + other',
    ])
  })

  it('lets an explicit aisle on the ingredient beat the dictionary', () => {
    const custom = ingredient('a', 0, '2 heads broccoli')
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'Bake' }],
      ingredients: [{ ...custom, aisle: 'Frozen' }],
    })
    expect(findLine(list, 'broccoli')?.aisle).toBe('Frozen')
  })

  it('keeps unitless items countable rather than treating them as one', () => {
    const list = build({
      plannedRecipes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
      ingredients: [
        ingredient('a', 0, '2 lemons'),
        ingredient('b', 0, '1 lemon'),
      ],
    })
    expect(findLine(list, 'lemons')?.amountLabel).toBe('3')
  })
})
