import { useState } from 'react'
import type { FormEvent } from 'react'
import { IconChefHat, IconLoader2 } from '@tabler/icons-react'
import { supabase } from '@/lib/supabase'

type Mode = 'password' | 'magic'

export function SignIn() {
  const [mode, setMode] = useState<Mode>('password')
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      if (mode === 'magic') {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: window.location.origin },
        })
        if (otpError) throw otpError
        setNotice('Check your email for the sign-in link.')
      } else if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        })
        if (signUpError) throw signUpError
        // With email confirmation on, there's no session yet — say so rather
        // than leaving the user staring at an unchanged screen.
        if (!data.session) setNotice('Account created. Confirm your email, then sign in.')
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signInError) throw signInError
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="signin">
      <div className="signin__mark">
        <IconChefHat size={30} stroke={1.6} />
      </div>
      <p className="serif signin__title">Marie&rsquo;s Kitchen</p>
      <p className="signin__sub">Your recipes, your week, your list.</p>

      <form className="signin__form" onSubmit={handleSubmit}>
        <label className="signin__label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          className="field"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="marie@example.com"
        />

        {mode === 'password' && (
          <>
            <label className="signin__label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              className="field"
              type="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSignUp ? 'At least 8 characters' : '••••••••'}
            />
          </>
        )}

        {error && <p className="signin__error">{error}</p>}
        {notice && <p className="signin__notice">{notice}</p>}

        <button className="btn btn--primary signin__submit" type="submit" disabled={busy}>
          {busy && <IconLoader2 size={16} className="spin" />}
          {mode === 'magic' ? 'Email me a link' : isSignUp ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <div className="signin__alt">
        {mode === 'password' ? (
          <>
            <button type="button" onClick={() => setIsSignUp((v) => !v)}>
              {isSignUp ? 'I already have an account' : 'Create an account'}
            </button>
            <span aria-hidden="true"> · </span>
            <button type="button" onClick={() => { setMode('magic'); setError(null) }}>
              Email me a link instead
            </button>
          </>
        ) : (
          <button type="button" onClick={() => { setMode('password'); setError(null) }}>
            Use a password instead
          </button>
        )}
      </div>
    </div>
  )
}
