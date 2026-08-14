import { QueryClient } from '@tanstack/react-query'

/**
 * Single-user app with a small dataset: keep data fresh enough to feel live
 * across devices, but don't refetch on every window focus while cooking.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Auth failures never succeed on retry; anything else gets two tries.
        const status = (error as { status?: number } | null)?.status
        if (status === 401 || status === 403) return false
        return failureCount < 2
      },
    },
    mutations: {
      retry: 0,
    },
  },
})

export const qk = {
  profile: ['profile'] as const,
  categories: ['categories'] as const,
  recipes: ['recipes'] as const,
  recipe: (id: string) => ['recipe', id] as const,
  plan: (weekStart: string) => ['plan', weekStart] as const,
  pantry: ['pantry'] as const,
  aisleRules: ['aisle-rules'] as const,
  groceryChecks: (weekStart: string) => ['grocery-checks', weekStart] as const,
  groceryExtras: (weekStart: string) => ['grocery-extras', weekStart] as const,
}
