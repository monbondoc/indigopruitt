import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { qk } from '@/lib/queryClient'
import { useUserIdGetter } from '@/auth/AuthProvider'
import type { PantryItem } from '@/lib/database.types'

export function usePantry() {
  return useQuery({
    queryKey: qk.pantry,
    queryFn: async (): Promise<PantryItem[]> => {
      const { data, error } = await supabase
        .from('pantry_items')
        .select('*')
        .order('is_low', { ascending: false })
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as PantryItem[]
    },
  })
}

export function useTogglePantryLow() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, isLow }: { id: string; isLow: boolean }) => {
      const { error } = await supabase.from('pantry_items').update({ is_low: isLow }).eq('id', id)
      if (error) throw error
    },
    onMutate: async ({ id, isLow }) => {
      await client.cancelQueries({ queryKey: qk.pantry })
      const previous = client.getQueryData<PantryItem[]>(qk.pantry)
      client.setQueryData<PantryItem[]>(qk.pantry, (items) =>
        items?.map((i) => (i.id === id ? { ...i, is_low: isLow } : i)),
      )
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(qk.pantry, context.previous)
    },
    // Deliberately no re-sort here: re-ordering the row the moment it is
    // tapped makes the list jump under the finger. It settles on next load.
    onSettled: () => client.invalidateQueries({ queryKey: qk.pantry, refetchType: 'none' }),
  })
}

export function useAddPantryItem() {
  const client = useQueryClient()
  const getUserId = useUserIdGetter()

  return useMutation({
    mutationFn: async ({ name, isLow = false }: { name: string; isLow?: boolean }) => {
      const { error } = await supabase
        .from('pantry_items')
        .insert({ user_id: getUserId(), name: name.trim(), is_low: isLow })
      if (error) {
        if (error.code === '23505') throw new Error(`"${name.trim()}" is already in the pantry.`)
        throw error
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.pantry }),
  })
}

export function useRenamePantryItem() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('pantry_items')
        .update({ name: name.trim() })
        .eq('id', id)
      if (error) {
        if (error.code === '23505') throw new Error(`"${name.trim()}" is already in the pantry.`)
        throw error
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.pantry }),
  })
}

export function useDeletePantryItem() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('pantry_items').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: qk.pantry }),
  })
}
