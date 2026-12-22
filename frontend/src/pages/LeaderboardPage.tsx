import { Link, useSearchParams } from 'react-router'
import { useApi, type Language } from '../api'
import { useSession } from '../session'

interface Row {
  rank: number
  username: string
  wpm: number
  accuracy: number
  created_at: string
}

interface Board {
  language: string
  entries: Row[]
  you: Row | null
}

const pill = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${active ? 'border-accent bg-accent text-accent-fg font-semibold' : 'border-border text-muted hover:text-text'}`

/** One table row; `you` highlights the logged-in user's row. */
function line(r: Row, you: boolean) {
  return (
    <tr key={`${r.rank}-${r.username}`} className={`border-t border-border ${you ? 'bg-accent-tint' : ''}`}>
      <td className="py-2 pl-4 font-mono text-muted">{r.rank}</td>
      <td className="py-2 font-mono">
        {r.username}
        {you && <span className="ml-2 text-xs font-semibold text-text">you</span>}
      </td>
      <td className={`py-2 text-right font-mono ${you ? 'font-semibold text-text' : 'text-accent'}`}>{r.wpm}</td>
      <td className="py-2 text-right font-mono">{r.accuracy.toFixed(1)}%</td>
      <td className="hidden py-2 pr-4 text-right text-muted sm:table-cell">
        {new Date(r.created_at).toLocaleDateString()}
      </td>
    </tr>
  )
}

export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams()
  const lang = params.get('lang') ?? 'git'
  const { user } = useSession()
  const { data: languages } = useApi<Language[]>('/languages')
  // refetch when the user changes, so "your rank" follows login and logout
  const { data: board, error } = useApi<Board>(`/leaderboard/${lang}?as=${user?.id ?? 'guest'}`)
  const youInTop = board?.entries.some((r) => r.username === user?.username)

  const signUp = (
    <>
      <Link to={`/register?next=${encodeURIComponent(`/test?lang=${lang}&s=60`)}`} className="text-info underline underline-offset-2 hover:text-text">Sign up</Link> and take a 60s test to get on the board.
    </>
  )

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold">Leaderboard</h1>
      <p className="mt-2 text-sm text-muted">Best 60-second test per person, at 90% accuracy or more.</p>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Language">
        {(languages ?? []).map((l) => (
          <button key={l.slug} type="button" aria-pressed={l.slug === lang} className={pill(l.slug === lang)}
            onClick={() => setParams({ lang: l.slug })}>
            {l.name}
          </button>
        ))}
      </div>

      {error && <p className="mt-8 text-error">{error}</p>}
      {!error && !board && <p className="mt-8 text-muted">Loading…</p>}
      {board && board.entries.length === 0 && (
        <div className="mt-8 rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <p>No ranked tests yet.</p>
          <p className="mt-2 text-sm text-muted">
            {user ? (
              <><Link to={`/test?lang=${lang}&s=60`} className="text-info underline underline-offset-2 hover:text-text">Take a 60s test</Link> and be the first.</>
            ) : (
              signUp
            )}
          </p>
        </div>
      )}
      {board && board.entries.length > 0 && (
        <table className="mt-8 w-full overflow-hidden rounded-lg border border-border bg-surface text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-2 pl-4 font-normal">#</th>
              <th className="py-2 font-normal">User</th>
              <th className="py-2 text-right font-normal">WPM</th>
              <th className="py-2 text-right font-normal">Accuracy</th>
              <th className="hidden py-2 pr-4 text-right font-normal sm:table-cell">Date</th>
            </tr>
          </thead>
          <tbody>
            {board.entries.map((r) => line(r, r.username === user?.username))}
            {board.you && !youInTop && (
              <>
                <tr aria-hidden="true">
                  <td colSpan={5} className="py-1 text-center text-muted">⋯</td>
                </tr>
                {line(board.you, true)}
              </>
            )}
          </tbody>
        </table>
      )}
      {board && !user && board.entries.length > 0 && <p className="mt-6 text-sm text-muted">{signUp}</p>}
      {board && user && !board.you && board.entries.length > 0 && (
        <p className="mt-6 text-sm text-muted">
          You are not ranked here yet. <Link to={`/test?lang=${lang}&s=60`} className="text-info underline underline-offset-2 hover:text-text">Take a 60s test</Link>.
        </p>
      )}
    </section>
  )
}
