import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorText, postJson, useApi, type Language } from '../api'
import Icon from '../components/Icon'
import ResultsScreen from '../components/ResultsScreen'
import SignUpPrompt from '../components/SignUpPrompt'
import TimedTest from '../components/TimedTest'
import type { Result } from '../engine/metrics'
import { useTouchOnly } from '../lib/prefs'
import { isLanguageLocked, useSession } from '../session'

interface Test {
  language: string
  duration_ms: number
  items: string[]
  token: string
}

// the server accepts a result 1.5 s before its own end of the test; keep a margin under that
const SERVER_SLACK_MS = 1000

const pill = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${active ? 'border-accent bg-accent text-accent-fg font-semibold' : 'border-border text-muted hover:text-text'}`

export default function TestPage() {
  const [params, setParams] = useSearchParams()
  const lang = params.get('lang') ?? 'git'
  const seconds = params.get('s') === '30' ? 30 : 60
  const { ready, user } = useSession()
  const locked = isLanguageLocked(user, lang)
  const touch = useTouchOnly()
  const { data: languages } = useApi<Language[]>('/languages')
  // `run` is part of the path only to fetch fresh items and a fresh ticket for every new test
  const [run, setRun] = useState(0)
  const { data: test, error } = useApi<Test>(locked ? null : `/languages/${lang}/test?seconds=${seconds}&run=${run}`)
  const [result, setResult] = useState<{ run: number; value: Result; status: string } | null>(null)
  // run ticket, asked for on the first key: the server starts its own clock then and binds the test to the user.
  // `readyAt` is when the server's clock has surely run the whole test (its start is before our reply came back).
  const runTicket = useRef<Promise<{ token: string; readyAt: number }> | null>(null)

  function start() {
    runTicket.current = null // never reuse the ticket of an earlier run
    if (!user || !test) return
    const durationMs = test.duration_ms
    runTicket.current = postJson<{ token: string }>('/tests/start', { token: test.token }).then(({ token }) => ({
      token,
      readyAt: performance.now() + durationMs - SERVER_SLACK_MS,
    }))
    runTicket.current.catch(() => {}) // reported when the result is saved
  }

  const choose = (next: { lang?: string; s?: number }) => {
    setParams({ lang: next.lang ?? lang, s: String(next.s ?? seconds) })
    setResult(null)
  }
  const newTest = () => {
    setResult(null)
    setRun((n) => n + 1)
  }

  async function finish(value: Result) {
    const thisRun = run
    setResult({ run: thisRun, value, status: user ? 'Saving…' : '' })
    if (!user) return // guest results are never sent
    if (!runTicket.current) {
      setResult((r) => (r?.run === thisRun ? { ...r, status: 'Not saved: the test started before you were logged in' } : r))
      return
    }
    try {
      const { token, readyAt } = await runTicket.current
      // a slow start request (e.g. the API waking up) means the server's clock started late: wait for it
      const wait = readyAt - performance.now()
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      await postJson('/tests/attempts', {
        token,
        wpm: value.wpm,
        raw_wpm: value.rawWpm,
        accuracy: value.accuracy,
        errors: value.errors,
        missed_keys: Object.fromEntries(value.missedKeys),
      })
      setResult((r) => (r?.run === thisRun ? { ...r, status: 'Saved' } : r))
    } catch (e) {
      setResult((r) => (r?.run === thisRun ? { ...r, status: `Not saved: ${errorText(e)}` } : r))
    }
  }

  const typing = test && ready && result?.run !== run
  const controls = (
    <div className={touch ? 'flex items-center gap-4 overflow-x-auto' : 'max-w-3xl mx-auto mb-8 flex flex-wrap items-center justify-between gap-4'}>
      <div className={`flex gap-2 ${touch ? '' : 'flex-wrap'}`} role="group" aria-label="Language">
        {(languages ?? []).map((l) => (
          <button key={l.slug} type="button" aria-pressed={l.slug === lang} className={`${pill(l.slug === lang)} shrink-0`}
            onClick={() => choose({ lang: l.slug })}>
            {isLanguageLocked(user, l.slug) && <Icon name="lock" size={14} className="mr-1.5" />}
            {l.name}
          </button>
        ))}
      </div>
      <div className="flex gap-2 shrink-0" role="group" aria-label="Duration">
        {[30, 60].map((s) => (
          <button key={s} type="button" aria-pressed={s === seconds} className={pill(s === seconds)}
            onClick={() => choose({ s })}>
            {s}s
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <section>
      <h1 className="sr-only">Typing test</h1>
      {!(touch && typing) && controls}

      {error && <p className="text-error">{error}</p>}
      {/* wait for the session too: a test started before we know who is logged in would get no run ticket */}
      {ready && locked && <SignUpPrompt next={`/test?lang=${lang}&s=${seconds}`} />}
      {!error && !(ready && (test || locked)) && <p className="text-muted">Loading test…</p>}

      {test && result?.run === run ? (
        <>
          <p role="status" className={`max-w-3xl mx-auto mb-6 text-sm ${result.status.startsWith('Not') ? 'text-error' : 'text-muted'}`}>
            {user ? (
              result.status
            ) : (
              <>
                Not saved.{' '}
                <Link to={`/register?next=${encodeURIComponent(`/test?lang=${lang}&s=${seconds}`)}`} className="text-info underline underline-offset-2 hover:text-text">Sign up</Link> to
                save your tests and appear on the leaderboard.
              </>
            )}
          </p>
          <ResultsScreen result={result.value} onRedo={newTest} kind="test" />
        </>
      ) : (
        test &&
        ready && (
          <TimedTest language={lang} controls={controls} key={`${lang}-${seconds}-${run}`} items={test.items} durationMs={test.duration_ms} onStart={start} onFinish={finish} />
        )
      )}
    </section>
  )
}
