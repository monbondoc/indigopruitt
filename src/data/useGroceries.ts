import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { qk } from '@/lib/queryClient'
import { useUserIdGetter } from '@/auth/AuthProvider'
import { buildGroceryList, type GroceryList } from '@/lib/groceries'
import type { IsoDate } from '@/lib/dates'
import type {
  Aisle, AisleRule, GroceryExtra, RecipeIngredient,
} from '@/lib/database.types'
import { usePlan } from './usePlan'
import { usePantry } from './usePantry'
import { useRecipeCards } from './useRecipes'

/** Ingredients for exactly the recipes on the plan. */
function usePlanIngredients(recipeIds: string[]) {
  const cacheKey = [...recipeIds].sort().join(',')

  return useQuery({
    queryKey: ['plan-ingredients', cacheKey],
    enabled: recipeIds.length > 0,
    queryFn: async (): Promise<RecipeIngredient[]> => {
      const { data, error } = await supabase
        .from('recipe_ingredients')
        .select('*')
        .in('recipe_id', recipeIds)
      if (error) throw error
      return (data ?? []) as RecipeIngredient[]
    },
  })
}

export function useAisleRules() {
  return useQuery({
    queryKey: qk.aisleRules,
    // The global dictionary barely changes; the user's own rows are few.
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<AisleRule[]> => {
      const { data, error } = await supabase.from('aisle_rules').select('*')
      if (error) throw error
      return (data ?? []) as AisleRule[]
    },
  })
}

function useGroceryChecks(weekStart: IsoDate) {
  return useQuery({
    queryKey: qk.groceryChecks(weekStart),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('grocery_checks')
        .select('item_key')
        .eq('week_start', weekStart)
      if (error) throw error
      return (data ?? []).map((row: { item_key: string }) => row.item_key)
    },
  })
}

function useGroceryExtras(weekStart: IsoDate) {
  return useQuery({
    queryKey: qk.groceryExtras(weekStart),
    queryFn: async (): Promise<GroceryExtra[]> => {
      const { data, error } = await supabase
        .from('grocery_extras')
        .select('*')
        .eq('week_start', weekStart)
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as GroceryExtra[]
    },
  })
}

export interface GroceryListResult {
  list: GroceryList
  plannedCount: number
  isLoading: boolean
  error: unknown
}

export function useGroceryList(weekStart: IsoDate): GroceryListResult {
  const plan = usePlan(weekStart)
  const recipes = useRecipeCards()
  const pantry = usePantry()
  const rules = useAisleRules()
  const checks = useGroceryChecks(weekStart)
  const extras = useGroceryExtras(weekStart)

  const recipeIds = useMemo(
    () => [...new Set((plan.data ?? []).map((entry) => entry.recipe_id))],
    [plan.data],
  )
  const ingredients = usePlanIngredients(recipeIds)

  const plannedRecipes = useMemo(() => {
    const byId = new Map((recipes.data ?? []).map((r) => [r.id, r.name]))
    return recipeIds
      .map((id) => ({ id, name: byId.get(id) ?? 'Recipe' }))
      .filter((r) => byId.has(r.id))
  }, [recipeIds, recipes.data])

  const list = useMemo(
    () =>
      buildGroceryList({
        plannedRecipes,
        ingredients: ingredients.data ?? [],
        pantry: pantry.data ?? [],
        rules: rules.data ?? [],
        extras: extras.data ?? [],
        checkedKeys: new Set(checks.data ?? []),
      }),
    [plannedRecipes, ingredients.data, pantry.data, rules.data, extras.data, checks.data],
  )

  return {
    list,
    plannedCount: plannedRecipes.length,
    isLoading:
      plan.isLoading ||
      recipes.isLoading ||
      pantry.isLoading ||
      rules.isLoading ||
      checks.isLoading ||
      extras.isLoading ||
      (recipeIds.length > 0 && ingredients.isLoading),
    error:
      plan.error ?? recipes.error ?? pantry.error ?? rules.error ??
      checks.error ?? extras.error ?? ingredients.error,
  }
}

export function useToggleGroceryCheck(weekStart: IsoDate) {
  const client = useQueryClient()
  const getUserId = useUserIdGetter()
  const key = qk.groceryChecks(weekStart)

  return useMutation({
    mutationFn: async ({ itemKey, checked }: { itemKey: string; checked: boolean }) => {
      if (checked) {
        const { error } = await supabase
          .from('grocery_checks')
          .upsert(
            { user_id: getUserId(), week_start: weekStart, item_key: itemKey },
            { onConflict: 'user_id,week_start,item_key' },
          )
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('grocery_checks')
          .delete()
          .eq('week_start', weekStart)
          .eq('item_key', itemKey)
        if (error) throw error
      }
    },
    onMutate: async ({ itemKey, checked }) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<string[]>(key)
      client.setQueryData<string[]>(key, (keys = []) =>
        checked ? [...new Set([...keys, itemKey])] : keys.filter((k) => k !== itemKey),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(key, context.previous)
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

/** Clears every tick for the week — "start a fresh shop". */
export function useClearGroceryChecks(weekStart: IsoDate) {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('grocery_checks')
        .delete()
        .eq('week_start', weekStart)
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.groceryChecks(weekStart) }),
  })
}

export function useAddGroceryExtra(weekStart: IsoDate) {
  const client = useQueryClient()
  const getUserId = useUserIdGetter()

  return useMutation({
    mutationFn: async ({ name, aisle }: { name: string; aisle: Aisle }) => {
      const { error } = await supabase
        .from('grocery_extras')
        .insert({ user_id: getUserId(), week_start: weekStart, name: name.trim(), aisle })
      if (error) {
        if (error.code === '23505') throw new Error(`"${name.trim()}" is already on the list.`)
        throw error
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.groceryExtras(weekStart) }),
  })
}

export function useRemoveGroceryExtra(weekStart: IsoDate) {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('grocery_extras').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.groceryExtras(weekStart) }),
  })
}

/**
 * Re-files an item into a different aisle by writing a personal rule. Because
 * the rule is keyed on the item term rather than on one recipe's line, the
 * correction sticks for every future week and every recipe that mentions it.
 */
export function useSetAisleRule() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async ({ term, aisle }: { term: string; aisle: Aisle }) => {
      const { error } = await supabase.rpc('set_aisle_rule', {
        rule_term: term,
        rule_aisle: aisle,
      })
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.aisleRules }),
  })
}
