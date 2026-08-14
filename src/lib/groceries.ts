/**
 * Builds the grocery list from the week's plan.
 *
 * The list is derived, never stored: change the plan and it rebuilds. The only
 * persisted state is which lines are ticked (grocery_checks) and which lines
 * were hand-added (grocery_extras), both keyed on the normalised item key so
 * they survive an edit to the recipe that produced them.
 */

import { AISLE_ORDER, DEFAULT_AISLE } from './database.types'
import type {
  Aisle, AisleRule, GroceryExtra, PantryItem, RecipeIngredient,
} from './database.types'
import { displayLabel, ingredientKey, resolveAisle } from './ingredients'
import { formatAmounts, sumAmounts, type Amount } from './quantity'

export interface GroceryLine {
  /** Normalised key — also the primary key of the check row. */
  key: string
  label: string
  /** "1½ cups + 2 cloves", or empty when nothing carried an amount. */
  amountLabel: string
  aisle: Aisle
  /** Which planned recipes want this. */
  recipeNames: string[]
  /** At least one contributing line was flagged as an estimate. */
  hasEstimate: boolean
  /** Also flagged low in the pantry. */
  fromPantry: boolean
  /** Hand-added to this week rather than coming from a recipe. */
  extraId: string | null
  checked: boolean
}

export interface GrocerySection {
  aisle: Aisle
  lines: GroceryLine[]
}

export interface GroceryList {
  sections: GrocerySection[]
  total: number
  done: number
  percent: number
}

export interface BuildGroceryInput {
  plannedRecipes: Array<{ id: string; name: string }>
  ingredients: RecipeIngredient[]
  pantry: PantryItem[]
  rules: AisleRule[]
  extras: GroceryExtra[]
  checkedKeys: Set<string>
}

interface Draft {
  key: string
  label: string
  amounts: Amount[]
  aisleVotes: Map<string, number>
  aisleOverride: Aisle | null
  recipeNames: Set<string>
  hasEstimate: boolean
  fromPantry: boolean
  extraId: string | null
}

function draftFor(drafts: Map<string, Draft>, key: string, label: string): Draft {
  const existing = drafts.get(key)
  if (existing) {
    // Prefer the fullest spelling we've seen as the display label.
    if (label.length > existing.label.length) existing.label = label
    return existing
  }
  const created: Draft = {
    key,
    label,
    amounts: [],
    aisleVotes: new Map(),
    aisleOverride: null,
    recipeNames: new Set(),
    hasEstimate: false,
    fromPantry: false,
    extraId: null,
  }
  drafts.set(key, created)
  return created
}

function voteAisle(draft: Draft, aisle: string) {
  draft.aisleVotes.set(aisle, (draft.aisleVotes.get(aisle) ?? 0) + 1)
}

function settleAisle(draft: Draft): Aisle {
  if (draft.aisleOverride) return draft.aisleOverride
  let best: { aisle: string; votes: number } | null = null
  for (const [aisle, votes] of draft.aisleVotes) {
    if (!best || votes > best.votes) best = { aisle, votes }
  }
  return (best?.aisle as Aisle) ?? DEFAULT_AISLE
}

export function buildGroceryList(input: BuildGroceryInput): GroceryList {
  const { plannedRecipes, ingredients, pantry, rules, extras, checkedKeys } = input

  const recipeNameById = new Map(plannedRecipes.map((r) => [r.id, r.name]))
  const drafts = new Map<string, Draft>()

  // 1. Everything the planned recipes call for.
  for (const ingredient of ingredients) {
    const recipeName = recipeNameById.get(ingredient.recipe_id)
    if (!recipeName) continue // belongs to a recipe no longer on the plan

    const key = ingredientKey(ingredient.item)
    if (!key) continue

    const draft = draftFor(drafts, key, displayLabel(ingredient.item))
    if (ingredient.quantity !== null && ingredient.quantity > 0) {
      draft.amounts.push({ quantity: Number(ingredient.quantity), unit: ingredient.unit })
    }
    // A hand-set aisle on the ingredient is an explicit instruction, not a vote.
    if (ingredient.aisle) draft.aisleOverride = ingredient.aisle as Aisle
    else voteAisle(draft, resolveAisle(ingredient.item, rules))

    draft.recipeNames.add(recipeName)
    if (ingredient.is_estimate) draft.hasEstimate = true
  }

  // 2. Pantry items running low. If a recipe already asked for it, flag the
  //    existing line rather than adding a duplicate.
  for (const item of pantry) {
    if (!item.is_low) continue
    const key = ingredientKey(item.name)
    if (!key) continue

    const existing = drafts.get(key)
    if (existing) {
      existing.fromPantry = true
      if (item.aisle) existing.aisleOverride = item.aisle as Aisle
      continue
    }

    const draft = draftFor(drafts, key, displayLabel(item.name))
    draft.fromPantry = true
    if (item.aisle) draft.aisleOverride = item.aisle as Aisle
    else voteAisle(draft, resolveAisle(item.name, rules))
  }

  // 3. Anything added by hand for this week.
  for (const extra of extras) {
    const key = ingredientKey(extra.name)
    if (!key) continue
    const draft = draftFor(drafts, key, displayLabel(extra.name))
    draft.extraId = extra.id
    draft.aisleOverride = (extra.aisle as Aisle) ?? DEFAULT_AISLE
  }

  // 4. Settle into sections.
  const byAisle = new Map<Aisle, GroceryLine[]>()
  let total = 0
  let done = 0

  for (const draft of drafts.values()) {
    const aisle = settleAisle(draft)
    const checked = checkedKeys.has(draft.key)
    total += 1
    if (checked) done += 1

    const line: GroceryLine = {
      key: draft.key,
      label: draft.label,
      amountLabel: formatAmounts(sumAmounts(draft.amounts)),
      aisle,
      recipeNames: [...draft.recipeNames].sort(),
      hasEstimate: draft.hasEstimate,
      fromPantry: draft.fromPantry,
      extraId: draft.extraId,
      checked,
    }

    const bucket = byAisle.get(aisle)
    if (bucket) bucket.push(line)
    else byAisle.set(aisle, [line])
  }

  const sections: GrocerySection[] = []
  for (const aisle of AISLE_ORDER) {
    const lines = byAisle.get(aisle)
    if (!lines || lines.length === 0) continue
    // Unchecked first so the list shortens from the top as you shop.
    lines.sort((a, b) => {
      if (a.checked !== b.checked) return a.checked ? 1 : -1
      return a.label.localeCompare(b.label)
    })
    sections.push({ aisle, lines })
  }

  return {
    sections,
    total,
    done,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
  }
}
