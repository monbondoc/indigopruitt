// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

/**
 * Mount smoke tests.
 *
 * These don't assert much behaviour — they exist so that a broken import, a
 * bad hook call or a missing export fails here instead of in the browser.
 * Supabase is stubbed so nothing touches the network.
 */

const signOut = vi.fn()
let sessionValue: { user: { id: string; email: string } } | null = null

vi.mock('@/lib/supabase', () => ({
  supabaseConfigError: null,
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: sessionValue }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut,
      signInWithPassword: async () => ({ data: {}, error: null }),
      signInWithOtp: async () => ({ data: {}, error: null }),
      signUp: async () => ({ data: { session: null }, error: null }),
    },
    from: () => {
      const result = Promise.resolve({ data: [], error: null })
      const builder: Record<string, unknown> = {}
      for (const method of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'gte', 'lte', 'in', 'order']) {
        builder[method] = () => builder
      }
      builder.then = result.then.bind(result)
      return builder
    },
    rpc: async () => ({ data: null, error: null }),
  },
}))

async function mount(children: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const { AuthProvider } = await import('@/auth/AuthProvider')
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>{children}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  // Explicit: RTL only auto-cleans when vitest runs with `globals: true`, and
  // without this each test's tree stays in document.body and poisons the next
  // test's screen queries.
  cleanup()
  sessionValue = null
  vi.clearAllMocks()
})

describe('App', () => {
  it('shows the sign-in screen when there is no session', async () => {
    const { default: App } = await import('@/App')
    await mount(<App />)

    await waitFor(() => {
      expect(screen.getByText(/Marie’s Kitchen/)).toBeTruthy()
    })
    expect(screen.getByLabelText(/email/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeTruthy()
  })

  it('renders the recipes screen and tab bar once signed in', async () => {
    sessionValue = { user: { id: 'u1', email: 'marie@example.com' } }
    const { default: App } = await import('@/App')
    await mount(<App />)

    await waitFor(() => {
      expect(screen.getByText(/What are we/)).toBeTruthy()
    })

    // All four tabs present, Recipes marked current.
    for (const label of ['Recipes', 'This week', 'Groceries', 'Pantry']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    expect(screen.getByRole('link', { current: 'page' })).toBeTruthy()

    // Empty state rather than a crash once the (empty) query settles.
    await waitFor(() => {
      expect(screen.getByText(/No recipes yet/)).toBeTruthy()
    })
  })
})

describe('screens mount individually', () => {
  it('renders the week screen', async () => {
    sessionValue = { user: { id: 'u1', email: 'marie@example.com' } }
    const { WeekScreen } = await import('@/screens/WeekScreen')
    const { WeekProvider } = await import('@/data/WeekContext')
    await mount(
      <WeekProvider>
        <WeekScreen />
      </WeekProvider>,
    )
    await waitFor(() => {
      expect(screen.getAllByText(/Plan this day/).length).toBe(7)
    })
  })

  it('renders the groceries screen with an empty derived list', async () => {
    sessionValue = { user: { id: 'u1', email: 'marie@example.com' } }
    const { GroceriesScreen } = await import('@/screens/GroceriesScreen')
    const { WeekProvider } = await import('@/data/WeekContext')
    await mount(
      <WeekProvider>
        <GroceriesScreen />
      </WeekProvider>,
    )
    await waitFor(() => {
      expect(screen.getByText(/Plan some meals/)).toBeTruthy()
    })
    expect(screen.getByRole('progressbar')).toBeTruthy()
  })

  it('renders the pantry screen', async () => {
    sessionValue = { user: { id: 'u1', email: 'marie@example.com' } }
    const { PantryScreen } = await import('@/screens/PantryScreen')
    await mount(<PantryScreen />)
    await waitFor(() => {
      expect(screen.getByText(/Nothing here yet/)).toBeTruthy()
    })
  })

  it('renders the new-recipe editor', async () => {
    sessionValue = { user: { id: 'u1', email: 'marie@example.com' } }
    const { RecipeEditorScreen } = await import('@/screens/RecipeEditorScreen')
    await mount(<RecipeEditorScreen />)
    await waitFor(() => {
      expect(screen.getByText('New recipe')).toBeTruthy()
    })
    expect(screen.getByLabelText('Ingredient 1')).toBeTruthy()
    expect(screen.getByLabelText('Step 1')).toBeTruthy()
  })
})
