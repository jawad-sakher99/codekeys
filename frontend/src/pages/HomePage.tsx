import { Link } from 'react-router'
import { useApi, type Language } from '../api'
import { isPassed } from '../progress'
import { useSession } from '../session'
import { fileName } from '../lib/syntax'

export default function HomePage() {
  const { data: languages, error } = useApi<Language[]>('/languages')
  const { progress } = useSession()
  // lesson keys start with the language slug (checked by the backend content tests)
  const passedIn = (slug: string) => Object.keys(progress).filter((k) => k.startsWith(`${slug}-`) && isPassed(progress, k)).length

  return (
    <section>
      <h1 className="max-w-2xl text-4xl sm:text-5xl font-semibold tracking-tight">Type real code. Learn what it does.</h1>
      <p className="mt-4 text-muted max-w-xl">
        Short lessons of Git, terminal, SQL, Python and C++. Every line you type comes with a one-line explanation.
      </p>

      {error && <p className="mt-10 text-error">{error}</p>}
      {!languages && !error && <p className="mt-10 text-muted">Loading languages…</p>}
      {languages?.length === 0 && <p className="mt-10 text-muted">No lessons yet. Check back soon.</p>}

      <ul className="mt-10 divide-y divide-border border-y border-border">
        {languages?.map((lang) => {
          const done = passedIn(lang.slug)
          return (
            <li key={lang.slug}>
              <Link to={`/learn/${lang.slug}`} className="group flex min-h-20 flex-wrap items-center gap-x-6 gap-y-2 py-4 hover:bg-surface">
                <span className="w-32 shrink-0 font-mono text-sm text-muted">{fileName(lang.slug)}</span>
                <span className="flex-1 min-w-40 text-lg font-semibold group-hover:text-accent">{lang.name}</span>
                <span className="flex items-center gap-3 text-sm text-muted">
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <span className="bar block h-full bg-accent" style={{ width: `${lang.lesson_count ? (done / lang.lesson_count) * 100 : 0}%` }} />
                  </span>
                  {lang.lesson_count} lessons · {done} passed
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
