import { Link } from 'react-router'
import { useApi, type Language } from '../api'
import { isPassed } from '../progress'
import { useSession } from '../session'

export default function HomePage() {
  const { data: languages, error } = useApi<Language[]>('/languages')
  const { progress } = useSession()
  // lesson keys start with the language slug (checked by the backend content tests)
  const passedIn = (slug: string) => Object.keys(progress).filter((k) => k.startsWith(`${slug}-`) && isPassed(progress, k)).length

  return (
    <section>
      <h1 className="text-4xl font-semibold tracking-tight">Type real code. Learn what it does.</h1>
      <p className="mt-3 text-muted max-w-xl">
        Short lessons of Git, terminal, SQL and Python. Every line you type comes with a one-line explanation.
      </p>

      {error && <p className="mt-10 text-error">{error}</p>}
      {!languages && !error && <p className="mt-10 text-muted">Loading languages…</p>}
      {languages?.length === 0 && <p className="mt-10 text-muted">No lessons yet. Check back soon.</p>}

      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {languages?.map((lang) => (
          <li key={lang.slug}>
            <Link
              to={`/learn/${lang.slug}`}
              className="group block h-full rounded-xl border border-border bg-surface p-6 hover:border-accent hover:bg-surface-2 transition-colors"
            >
              <h2 className="font-mono text-lg font-semibold group-hover:text-accent">{lang.name}</h2>
              <p className="mt-2 text-sm text-muted">
                {lang.lesson_count} lessons · {passedIn(lang.slug)} passed
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
