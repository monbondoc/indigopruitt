import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { qk } from '@/lib/queryClient'
import { useUserIdGetter } from '@/auth/AuthProvider'
import { DISH_PALETTE, TYPE_CHIP } from '@/lib/theme'
import type { Category, CategoryKind } from '@/lib/database.types'

export function useCategories() {
  return useQuery({
    queryKey: qk.categories,
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Category[]
    },
  })
}

export function splitCategories(all: Category[] | undefined) {
  return {
    types: (all ?? []).filter((c) => c.kind === 'type'),
    dishes: (all ?? []).filter((c) => c.kind === 'dish'),
  }
}

export function useCreateCategory() {
  const client = useQueryClient()
  const getUserId = useUserIdGetter()

  return useMutation({
    mutationFn: async ({ kind, name }: { kind: CategoryKind; name: string }) => {
      const userId = getUserId()
      const existing = (client.getQueryData<Category[]>(qk.categories) ?? []).filter(
        (c) => c.kind === kind,
      )

      // Cycle the palette by how many dish chips already exist, so consecutive
      // additions don't land on the same colour.
      const swatch =
        kind === 'dish' ? DISH_PALETTE[existing.length % DISH_PALETTE.length] : TYPE_CHIP

      const { data, error } = await supabase
        .from('categories')
        .insert({
          user_id: userId,
          kind,
          name: name.trim(),
          bg_color: swatch.bg,
          fg_color: swatch.fg,
          sort_order: (existing.at(-1)?.sort_order ?? 0) + 10,
        })
        .select()
        .single()

      if (error) {
        if (error.code === '23505') throw new Error(`"${name.trim()}" already exists.`)
        throw error
      }
      return data as Category
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.categories }),
  })
}

export function useRenameCategory() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('categories')
        .update({ name: name.trim() })
        .eq('id', id)
      if (error) {
        if (error.code === '23505') throw new Error(`"${name.trim()}" already exists.`)
        throw error
      }
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: qk.categories })
      // recipe_cards embeds the chip name, so the grid has to refetch too.
      client.invalidateQueries({ queryKey: qk.recipes })
    },
  })
}

/**
 * How many recipes still carry this chip. Deleting is allowed either way —
 * the FK is ON DELETE SET NULL — but the user should be told first.
 */
export function useCategoryUsage() {
  return useMutation({
    mutationFn: async (id: string): Promise<number> => {
      const { data, error } = await supabase.rpc('category_usage', { target_category: id })
      if (error) throw error
      return (data as number) ?? 0
    },
  })
}

export function useDeleteCategory() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: qk.categories })
      client.invalidateQueries({ queryKey: qk.recipes })
    },
  })
}
