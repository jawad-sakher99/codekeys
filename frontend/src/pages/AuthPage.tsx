import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { errorText } from '../api'
import { useSession } from '../session'

const field =
  'mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-text focus:border-accent'

/** Login and register share one form; `mode` picks the fields and the API call. */
export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useSession()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'

  if (user) return <Navigate to="/" replace />

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const value = (name: string) => String(form.get(name) ?? '')
    setBusy(true)
    setError(null)
    try {
      if (isRegister) await register(value('username'), value('email'), value('password'))
      else await login(value('login'), value('password'))
      navigate('/')
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-sm">
      <h1 className="text-2xl font-semibold">{isRegister ? 'Create an account' : 'Log in'}</h1>
      <p className="mt-2 text-sm text-muted">
        {isRegister
          ? 'Your progress in this browser comes with you.'
          : 'Progress you made as a guest in this browser is added to your account.'}
      </p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        {isRegister ? (
          <>
            <label className="block text-sm">
              Username
              <input name="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_\-]+"
                title="3-32 letters, digits, _ or -" autoComplete="username" className={field} />
            </label>
            <label className="block text-sm">
              Email
              <input name="email" type="email" required autoComplete="email" className={field} />
            </label>
          </>
        ) : (
          <label className="block text-sm">
            Username or email
            <input name="login" required autoComplete="username" className={field} />
          </label>
        )}
        <label className="block text-sm">
          Password
          <input name="password" type="password" required minLength={isRegister ? 8 : 1}
            autoComplete={isRegister ? 'new-password' : 'current-password'} className={field}
            aria-describedby={isRegister ? 'password-hint' : undefined} />
        </label>
        {isRegister && <p id="password-hint" className="-mt-3 text-xs text-muted">At least 8 characters.</p>}
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}
          className="w-full rounded-md bg-accent px-4 py-2 font-semibold text-bg disabled:opacity-60">
          {isRegister ? 'Sign up' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {isRegister ? 'Already have an account? ' : 'New here? '}
        <Link to={isRegister ? '/login' : '/register'} className="text-info underline underline-offset-2 hover:text-text">
          {isRegister ? 'Log in' : 'Create an account'}
        </Link>
      </p>
    </section>
  )
}
