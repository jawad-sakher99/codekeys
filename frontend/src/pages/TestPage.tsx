import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorText, postJson, useApi, type Language } from '../api'
import ResultsScreen from '../components/ResultsScreen'
import TimedTest from '../components/TimedTest'
import type { Result } from '../engine/metrics'
import { useSession } from '../session'

interface Test {
  language: string
  duration_ms: number
  items: string[]
  token: string
}

const pill = (active: boolean) =>
  `px-3 py-1.5 rounded-md border text-sm ${active ? 'border-accent text-accent' : 'border-border text-muted hover:text-text'}`

export default function TestPage() {
  const [params, setParams] = useSearchParams()
  const lang = params.get('lang') ?? 'git'
  const seconds = params.get('s') === '30' ? 30 : 60
  const { user } = useSession()
  const { data: languages } = useApi<Language[]>('/languages')
  // `run` is part of the path only to fetch fresh items and a fresh ticket for every new test
  const [run, setRun] = useState(0)
  const { data: test, error } = useApi<Test>(`/languages/${lang}/test?seconds=${seconds}&run=${run}`)
  const [result, setResult] = useState<{ run: number; value: Result; status: string } | null>(null)
  // run ticket, asked for on the first key: the server starts its own clock then and binds the test to the user
  const runTicket = useRef<Promise<{ token: string }> | null>(null)

  function start() {
    if (!user || !test) return
    runTicket.current = postJson<{ token: string }>('/tests/start', { token: test.token })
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
    if (!user || !runTicket.current) return
    try {
      const { token } = await runTicket.current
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

  return (
    <section>
      <div className="max-w-3xl mx-auto mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Language">
          {(languages ?? []).map((l) => (
            <button key={l.slug} type="button" aria-pressed={l.slug === lang} className={pill(l.slug === lang)}
              onClick={() => choose({ lang: l.slug })}>
              {l.name}
            </button>
          ))}
        </div>
        <div className="flex gap-2" role="group" aria-label="Duration">
          {[30, 60].map((s) => (
            <button key={s} type="button" aria-pressed={s === seconds} className={pill(s === seconds)}
              onClick={() => choose({ s })}>
              {s}s
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-error">{error}</p>}
      {!error && !test && <p className="text-muted">Loading test…</p>}

      {test && result?.run === run ? (
        <>
          <p role="status" className={`max-w-3xl mx-auto mb-6 text-sm ${result.status.startsWith('Not') ? 'text-error' : 'text-muted'}`}>
            {user ? (
              result.status
            ) : (
              <>
                <Link to="/register" className="text-info hover:underline">Sign up</Link> to save your tests and
                appear on the leaderboard.
              </>
            )}
          </p>
          <ResultsScreen result={result.value} onRedo={newTest} kind="test" />
        </>
      ) : (
        test && <TimedTest key={`${lang}-${seconds}-${run}`} items={test.items} durationMs={test.duration_ms} onStart={start} onFinish={finish} />
      )}
    </section>
  )
}
