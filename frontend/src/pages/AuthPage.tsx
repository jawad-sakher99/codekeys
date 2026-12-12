import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { errorText } from '../api'
import preview from '../assets/lesson-preview.png'
import { useSession } from '../session'
import { Bio } from './AboutPage'

const field =
  'mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-text focus:border-accent'
const link = 'text-info underline underline-offset-2 hover:text-text'
const REPO = 'https://github.com/jawad-sakher99/codekeys'

/** Where to go after logging in: only a path on this site, so ?next= can never send someone to another site. */
function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/'
}

/** The site needs an account, so this page is the front door: it says what CodeKeys is before asking to sign up. */
function Intro() {
  return (
    <div>
      <p className="font-mono font-semibold">
        <span className="text-accent">&gt;_</span> CodeKeys
      </p>
      <h2 className="mt-3 text-2xl font-semibold">A typing trainer for programmers.</h2>
      <p className="mt-3 text-muted">
        Type real Git, terminal, SQL and Python code, and read a one-line explanation of every line you type.
        Lessons open step by step; timed tests, your progress over time and a leaderboard come with it.
      </p>
      <img src={preview} width={1568} height={1096}
        alt="A CodeKeys lesson in the dark theme: the line git commit -m is typed in a code editor, with its explanation and an on-screen keyboard below"
        className="mt-6 h-auto w-full rounded-md border border-border" />
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link to="/about" className={`${link} inline-flex min-h-11 items-center`}>About and feedback</Link>
        <a href={REPO} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex min-h-11 items-center`}>Source code on GitHub</a>
      </p>
    </div>
  )
}

/** Login and register share one form; `mode` picks the fields and the API call. */
export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, notice, login, register } = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'

  if (user) return <Navigate to={next} replace />

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const value = (name: string) => String(form.get(name) ?? '')
    setBusy(true)
    setError(null)
    try {
      if (isRegister) await register(value('username'), value('email'), value('password'), value('hp_field'))
      else await login(value('login'), value('password'))
      navigate(next, { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const other = `${isRegister ? '/login' : '/register'}${next === '/' ? '' : `?next=${encodeURIComponent(next)}`}`

  return (
    <>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <Intro />
        <section aria-labelledby="auth-title" className="w-full max-w-sm lg:mt-1">
          <h1 id="auth-title" className="text-2xl font-semibold">{isRegister ? 'Create an account' : 'Log in'}</h1>
          <p className="mt-2 text-sm text-muted">
            {isRegister ? 'Free. Your lessons, tests and progress are saved to your account.' : 'Welcome back.'}
          </p>
          {notice && !error && (
            <p role="alert" className="mt-4 rounded-md border border-error px-3 py-2 text-sm text-error">{notice}</p>
          )}
          <form onSubmit={submit} className="mt-6 space-y-4">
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
            {isRegister && (
              // honeypot, as on the feedback form: hidden from people and screen readers, so only bots fill it.
              // Its name and label match nothing that browsers or password managers autofill.
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Leave this empty
                  <input name="hp_field" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-error">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy}
              className="min-h-11 w-full rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg disabled:opacity-60">
              {isRegister ? 'Sign up' : 'Log in'}
            </button>
          </form>
          <p className="mt-6 text-sm text-muted">
            {isRegister ? 'Already have an account? ' : 'New here? '}
            <Link to={other} className={link}>
              {isRegister ? 'Log in' : 'Create an account'}
            </Link>
          </p>
        </section>
      </div>
      <section aria-labelledby="about-title" className="mt-12 max-w-2xl border-t border-border pt-8">
        <h2 id="about-title" className="text-xl font-semibold">About</h2>
        <p className="mt-2 text-muted">Made by Jawad Sakher Bani Amer</p>
        <Bio quiet />
      </section>
    </>
  )
}
