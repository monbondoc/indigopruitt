import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { qk } from '@/lib/queryClient'
import { addDays, fromIsoDate, toIsoDate, type IsoDate } from '@/lib/dates'
import type { PlanEntry } from '@/lib/database.types'

export function usePlan(weekStart: IsoDate) {
  const weekEnd = toIsoDate(addDays(fromIsoDate(weekStart), 6))

  return useQuery({
    queryKey: qk.plan(weekStart),
    queryFn: async (): Promise<PlanEntry[]> => {
      const { data, error } = await supabase
        .from('plan_entries')
        .select('*')
        .gte('plan_date', weekStart)
        .lte('plan_date', weekEnd)
        .order('plan_date', { ascending: true })
        .order('position', { ascending: true })
      if (error) throw error
      return (data ?? []) as PlanEntry[]
    },
  })
}

/**
 * Sets (or with a null recipe, clears) a single day. Runs through an RPC so
 * the delete and insert are one transaction — a half-applied swap would leave
 * the day looking empty.
 */
export function useSetPlanDay(weekStart: IsoDate) {
  const client = useQueryClient()

  return useMutation({
    mutationFn: async ({ date, recipeId }: { date: IsoDate; recipeId: string | null }) => {
      const { error } = await supabase.rpc('set_plan_day', {
        target_date: date,
        target_recipe: recipeId,
      })
      if (error) throw error
    },
    onMutate: async ({ date, recipeId }) => {
      await client.cancelQueries({ queryKey: qk.plan(weekStart) })
      const previous = client.getQueryData<PlanEntry[]>(qk.plan(weekStart))

      client.setQueryData<PlanEntry[]>(qk.plan(weekStart), (entries) => {
        const withoutDay = (entries ?? []).filter((e) => e.plan_date !== date)
        if (!recipeId) return withoutDay
        return [
          ...withoutDay,
          {
            id: `optimistic-${date}`,
            user_id: '',
            plan_date: date,
            recipe_id: recipeId,
            position: 0,
            created_at: new Date().toISOString(),
          },
        ].sort((a, b) => a.plan_date.localeCompare(b.plan_date))
      })

      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(qk.plan(weekStart), context.previous)
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: qk.plan(weekStart) })
      client.invalidateQueries({ queryKey: ['plan-ingredients'] })
    },
  })
}
