import { Link } from 'react-router'
import { useApi } from '../api'
import AccuracyChart, { type Point } from '../components/AccuracyChart'
import { useSession } from '../session'

interface Stats {
  languages: { slug: string; name: string; lesson_count: number; lessons_passed: number; best_wpm: number | null; tests_taken: number }[]
  history: Point[]
  missed_keys: [string, number][]
}

const showKey = (k: string) => (k === '\n' ? '↵' : k === ' ' ? '␣' : k === '\t' ? '⇥' : k)


const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export default function ProgressPage() {
  const { ready, user } = useSession()
  if (!ready) return <p className="text-muted">Loading…</p>
  if (!user) {
    return (
      <section className="mx-auto max-w-md text-center">
        <h1 className="text-2xl font-semibold">Your progress</h1>
        <p className="mt-3 text-muted">
          Sign up to keep your results, see your accuracy over time and the keys you miss most.
        </p>
        <p className="mt-6 flex justify-center gap-3">
          <Link to="/register" className="rounded-md bg-accent px-4 py-2 font-semibold text-bg">Sign up</Link>
          <Link to="/login" className="rounded-md border border-border px-4 py-2">Log in</Link>
        </p>
      </section>
    )
  }
  return <Dashboard />
}

function Dashboard() {
  const { data, error } = useApi<Stats>('/stats')
  if (error) return <p className="text-error">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>

  return (
    <section className="space-y-10">
      <h1 className="text-2xl font-semibold">Your progress</h1>

      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {data.languages.map((l) => (
          <li key={l.slug} className="rounded-lg border border-border bg-surface px-4 py-3">
            <p className="text-sm text-muted">{l.name}</p>
            <p className="mt-1 font-mono text-3xl">
              {l.best_wpm ?? '–'} <span className="text-sm text-muted">best wpm</span>
            </p>
            <p className="mt-1 text-xs text-muted">
              {l.lessons_passed}/{l.lesson_count} lessons · {plural(l.tests_taken, 'test')}
            </p>
          </li>
        ))}
      </ul>

      {data.history.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p>No results yet.</p>
          <p className="mt-2 text-sm text-muted">
            Finish a <Link to="/" className="text-info underline underline-offset-2 hover:text-text">lesson</Link> or take a{' '}
            <Link to="/test" className="text-info underline underline-offset-2 hover:text-text">test</Link>, and your accuracy shows up here.
          </p>
        </div>
      ) : (
        <>
          <div>
            <h2 className="mb-3 text-sm text-muted">Accuracy, last {plural(data.history.length, 'result')}</h2>
            <AccuracyChart points={data.history} />
          </div>
          <div>
            <h2 className="text-sm text-muted">Most-missed keys</h2>
            {data.missed_keys.length === 0 ? (
              <p className="mt-2 text-sm">None yet. Clean typing.</p>
            ) : (
              <ol className="mt-3 flex flex-wrap gap-3">
                {data.missed_keys.map(([key, n]) => (
                  <li key={key} className="flex items-center gap-1.5">
                    <kbd className="min-w-9 rounded-md border border-b-4 border-border bg-surface-2 px-2 py-1 text-center font-mono">
                      {showKey(key)}
                    </kbd>
                    <span className="text-xs text-muted">×{n}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  )
}
