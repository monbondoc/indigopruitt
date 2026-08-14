import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * Set when the project hasn't been pointed at a Supabase instance yet.
 *
 * Deliberately not a throw: this module is imported by nearly everything, so
 * throwing here takes down the whole bundle and leaves a blank page with only
 * a console message. Instead App renders a setup screen that says what to do.
 */
export const supabaseConfigError: string | null =
  !url || !anonKey
    ? 'Copy .env.example to .env.local and fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from your Supabase project settings, then restart the dev server.'
    : null

export const supabase = createClient(
  url || 'https://not-configured.supabase.co',
  anonKey || 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)
