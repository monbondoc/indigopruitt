import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { queryClient } from '@/lib/queryClient'

interface AuthContextValue {
  session: Session | null
  user: User | null
  /** True until the first session lookup resolves — avoids a sign-in flash. */
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return
      setSession(next)
      setLoading(false)
      // Never let one account's cached rows survive into another session.
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
        queryClient.clear()
      }
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signOut: async () => {
        await supabase.auth.signOut()
        queryClient.clear()
      },
    }),
    [session, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}

/**
 * Getter for the signed-in user's id, for writes that must stamp user_id.
 *
 * Returns a function rather than the id itself so the "are we signed in" check
 * happens when the write runs, not while rendering. A hook that threw during
 * render would take down the whole screen if it were ever mounted outside the
 * auth guard, or during the moment before the session resolves; this way a
 * signed-out write surfaces as an ordinary mutation error instead.
 */
export function useUserIdGetter(): () => string {
  const { user } = useAuth()
  return () => {
    if (!user) throw new Error('You appear to be signed out. Sign in again to save this.')
    return user.id
  }
}
