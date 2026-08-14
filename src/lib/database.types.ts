/**
 * Hand-maintained mirror of supabase/migrations.
 *
 * Once you have the Supabase CLI linked you can regenerate this instead:
 *   npx supabase gen types typescript --linked > src/lib/database.types.ts
 */

export type CategoryKind = 'type' | 'dish'

export type Aisle =
  | 'Produce'
  | 'Meat + seafood'
  | 'Dairy'
  | 'Bakery'
  | 'Frozen'
  | 'Pantry + other'

/** Display order of the grocery list sections. */
export const AISLE_ORDER: Aisle[] = [
  'Produce',
  'Meat + seafood',
  'Dairy',
  'Bakery',
  'Frozen',
  'Pantry + other',
]

export const DEFAULT_AISLE: Aisle = 'Pantry + other'

export interface Profile {
  id: string
  display_name: string
  week_starts_on: number
  created_at: string
}

export interface Category {
  id: string
  user_id: string
  kind: CategoryKind
  name: string
  bg_color: string
  fg_color: string
  sort_order: number
  created_at: string
}

export interface Recipe {
  id: string
  user_id: string
  name: string
  type_id: string | null
  dish_id: string | null
  time_minutes: number | null
  serves: number | null
  has_estimates: boolean
  source: string | null
  source_url: string | null
  cover_gradient: string
  icon: string
  notes: string | null
  created_at: string
  updated_at: string
}

/** public.recipe_cards — recipe joined to both chips plus the made count. */
export interface RecipeCard extends Recipe {
  type_name: string | null
  dish_name: string | null
  dish_bg_color: string | null
  dish_fg_color: string | null
  made_count: number
  last_made_at: string | null
}

export interface RecipeIngredient {
  id: string
  recipe_id: string
  user_id: string
  position: number
  raw_text: string
  quantity: number | null
  unit: string | null
  item: string
  is_estimate: boolean
  aisle: string | null
}

export interface RecipeStep {
  id: string
  recipe_id: string
  user_id: string
  position: number
  body: string
}

export interface RecipeMake {
  id: string
  recipe_id: string
  user_id: string
  made_on: string
  created_at: string
}

export interface PlanEntry {
  id: string
  user_id: string
  plan_date: string
  recipe_id: string
  position: number
  created_at: string
}

export interface PantryItem {
  id: string
  user_id: string
  name: string
  is_low: boolean
  aisle: string | null
  updated_at: string
  created_at: string
}

export interface GroceryCheck {
  user_id: string
  week_start: string
  item_key: string
  checked_at: string
}

export interface GroceryExtra {
  id: string
  user_id: string
  week_start: string
  name: string
  aisle: string
  created_at: string
}

export interface AisleRule {
  id: string
  user_id: string | null
  term: string
  aisle: string
  created_at: string
}
