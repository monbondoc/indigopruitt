import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { qk } from '@/lib/queryClient'
import { useUserIdGetter } from '@/auth/AuthProvider'
import { parseIngredient } from '@/lib/ingredients'
import type { RecipeCard, RecipeIngredient, RecipeStep } from '@/lib/database.types'

export function useRecipeCards() {
  return useQuery({
    queryKey: qk.recipes,
    queryFn: async (): Promise<RecipeCard[]> => {
      const { data, error } = await supabase
        .from('recipe_cards')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as RecipeCard[]
    },
  })
}

export interface RecipeDetail {
  ingredients: RecipeIngredient[]
  steps: RecipeStep[]
}

export function useRecipeDetail(recipeId: string | undefined) {
  return useQuery({
    queryKey: qk.recipe(recipeId ?? 'none'),
    enabled: Boolean(recipeId),
    queryFn: async (): Promise<RecipeDetail> => {
      const [ingredients, steps] = await Promise.all([
        supabase
          .from('recipe_ingredients')
          .select('*')
          .eq('recipe_id', recipeId!)
          .order('position', { ascending: true }),
        supabase
          .from('recipe_steps')
          .select('*')
          .eq('recipe_id', recipeId!)
          .order('position', { ascending: true }),
      ])

      if (ingredients.error) throw ingredients.error
      if (steps.error) throw steps.error

      return {
        ingredients: (ingredients.data ?? []) as RecipeIngredient[],
        steps: (steps.data ?? []) as RecipeStep[],
      }
    },
  })
}

export interface RecipeInput {
  id?: string | null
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
  /** One raw line per ingredient, exactly as typed. */
  ingredientLines: string[]
  stepLines: string[]
}

export function useSaveRecipe() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (input: RecipeInput): Promise<string> => {
      const parsed = input.ingredientLines
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const p = parseIngredient(line)
          return {
            raw_text: p.raw,
            quantity: p.quantity,
            unit: p.unit,
            item: p.item,
            is_estimate: p.isEstimate,
            aisle: null,
          }
        })

      const payload = {
        id: input.id ?? null,
        name: input.name,
        type_id: input.type_id,
        dish_id: input.dish_id,
        time_minutes: input.time_minutes,
        serves: input.serves,
        // An "(est.)" anywhere in the list implies the banner, whether or not
        // the toggle was flipped by hand.
        has_estimates: input.has_estimates || parsed.some((p) => p.is_estimate),
        source: input.source,
        source_url: input.source_url,
        cover_gradient: input.cover_gradient,
        icon: input.icon,
        notes: input.notes,
        ingredients: parsed,
        steps: input.stepLines
          .map((line) => line.trim())
          .filter(Boolean)
          .map((body) => ({ body })),
      }

      const { data, error } = await supabase.rpc('save_recipe', { payload })
      if (error) throw error
      return data as string
    },
    onSuccess: (recipeId) => {
      client.invalidateQueries({ queryKey: qk.recipes })
      client.invalidateQueries({ queryKey: qk.recipe(recipeId) })
      // Ingredients changed, so any week containing this recipe re-derives.
      client.invalidateQueries({ queryKey: ['plan-ingredients'] })
    },
  })
}

export function useDeleteRecipe() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (recipeId: string) => {
      const { error } = await supabase.from('recipes').delete().eq('id', recipeId)
      if (error) throw error
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: qk.recipes })
      client.invalidateQueries({ queryKey: ['plan'] })
      client.invalidateQueries({ queryKey: ['plan-ingredients'] })
    },
  })
}

/** Bumps the made count, optimistically so the button responds immediately. */
export function useMarkMade() {
  const client = useQueryClient()
  const getUserId = useUserIdGetter()

  return useMutation({
    mutationFn: async (recipeId: string) => {
      const { error } = await supabase
        .from('recipe_makes')
        .insert({ recipe_id: recipeId, user_id: getUserId() })
      if (error) throw error
    },
    onMutate: async (recipeId) => {
      await client.cancelQueries({ queryKey: qk.recipes })
      const previous = client.getQueryData<RecipeCard[]>(qk.recipes)
      client.setQueryData<RecipeCard[]>(qk.recipes, (cards) =>
        cards?.map((c) =>
          c.id === recipeId
            ? { ...c, made_count: c.made_count + 1, last_made_at: new Date().toISOString() }
            : c,
        ),
      )
      return { previous }
    },
    onError: (_error, _recipeId, context) => {
      if (context?.previous) client.setQueryData(qk.recipes, context.previous)
    },
    onSettled: () => client.invalidateQueries({ queryKey: qk.recipes }),
  })
}

/** Removes the most recent make only — matches the single-level Undo. */
export function useUndoMake() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (recipeId: string) => {
      const { error } = await supabase.rpc('undo_last_make', { target_recipe: recipeId })
      if (error) throw error
    },
    onMutate: async (recipeId) => {
      await client.cancelQueries({ queryKey: qk.recipes })
      const previous = client.getQueryData<RecipeCard[]>(qk.recipes)
      client.setQueryData<RecipeCard[]>(qk.recipes, (cards) =>
        cards?.map((c) =>
          c.id === recipeId ? { ...c, made_count: Math.max(0, c.made_count - 1) } : c,
        ),
      )
      return { previous }
    },
    onError: (_error, _recipeId, context) => {
      if (context?.previous) client.setQueryData(qk.recipes, context.previous)
    },
    onSettled: () => client.invalidateQueries({ queryKey: qk.recipes }),
  })
}
