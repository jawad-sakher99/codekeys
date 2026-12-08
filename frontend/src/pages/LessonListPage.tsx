import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useApi, type Language, type LessonSummary } from '../api'
import Stars from '../components/Stars'
import { isPassed, isUnlocked } from '../progress'
import { useSession } from '../session'

const LEVELS: Record<number, string> = { 1: 'Symbols', 2: 'Commands', 3: 'Lines', 4: 'Snippets' }

export default function LessonListPage() {
  const { slug = '' } = useParams()
  const { data: lessons, error } = useApi<LessonSummary[]>(`/languages/${slug}/lessons`)
  const { data: languages } = useApi<Language[]>('/languages')
  const name = languages?.find((l) => l.slug === slug)?.name ?? slug
  const { progress, ready, user } = useSession()
  const [chosenLevel, setChosenLevel] = useState<number | null>(null)

  if (error)
    return (
      <p role="alert" className="text-error">
        {error}. <Link to="/" className="text-info underline underline-offset-2 hover:text-text">Go home</Link>
      </p>
    )
  if (!lessons || !ready) return <p className="text-muted">Loading lessons…</p>

  const rows = lessons.map((lesson, i) => ({
    lesson,
    unlocked: isUnlocked(progress, i === 0 ? null : lessons[i - 1].key, user?.is_admin),
    stars: progress[lesson.key]?.stars ?? 0,
  }))
  const passed = rows.filter((r) => isPassed(progress, r.lesson.key)).length
  // open the tab of the first lesson still to do
  const current = rows.find((r) => r.unlocked && r.stars === 0) ?? rows[rows.length - 1]
  const level = chosenLevel ?? current?.lesson.level ?? 1
  const levels = [...new Set(lessons.map((l) => l.level))]

  return (
    <section>
      <Link to="/" className="text-sm text-muted hover:text-text">
        ← All languages
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-mono text-3xl font-semibold">{name}</h1>
        <p className="text-sm text-muted">
          {passed} of {lessons.length} lessons passed
        </p>
      </div>
      <div
        className="mt-3 h-1.5 rounded-full bg-surface-2 overflow-hidden"
        role="progressbar"
        aria-label="Lessons passed"
        aria-valuemin={0}
        aria-valuemax={lessons.length}
        aria-valuenow={passed}
      >
        <div className="h-full bg-accent" style={{ width: `${(passed / lessons.length) * 100}%` }} />
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-[12rem_1fr]">
        <nav aria-label="Levels" className="flex md:flex-col gap-2 overflow-x-auto">
          {levels.map((lv) => (
            <button
              key={lv}
              onClick={() => setChosenLevel(lv)}
              aria-current={lv === level ? 'true' : undefined}
              className={`text-left whitespace-nowrap rounded-lg px-4 py-2.5 text-sm border ${
                lv === level
                  ? 'border-accent bg-surface text-text'
                  : 'border-transparent text-muted hover:text-text hover:bg-surface'
              }`}
            >
              <span className="font-mono text-xs text-muted mr-2">L{lv}</span>
              {LEVELS[lv] ?? `Level ${lv}`}
            </button>
          ))}
        </nav>

        <ol className="space-y-2">
          {rows
            .filter((r) => r.lesson.level === level)
            .map(({ lesson, unlocked, stars }) => (
              <li
                key={lesson.id}
                // locked rows: dashed border and muted title, never opacity (it would drop the text below 4.5:1)
                className={`flex items-center gap-4 rounded-lg border bg-surface px-4 py-3 ${
                  unlocked ? 'border-border' : 'border-dashed border-border'
                }`}
              >
                <span className="font-mono text-sm text-muted w-6 text-right">{lesson.position}</span>
                <div className="flex-1 min-w-0">
                  <p className={`font-medium truncate ${unlocked ? '' : 'text-muted'}`}>{lesson.title}</p>
                  <p className="text-xs text-muted">{lesson.item_count} items</p>
                </div>
                {unlocked ? (
                  <>
                    <Stars count={stars} className="text-base" />
                    <Link
                      to={`/lesson/${lesson.id}`}
                      className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-bg hover:brightness-110"
                      aria-label={`${stars ? 'Redo' : 'Start'} ${lesson.title}`}
                    >
                      {stars ? 'Redo' : 'Start'}
                    </Link>
                  </>
                ) : (
                  <span className="text-sm text-muted" aria-label={`${lesson.title} is locked`}>
                    🔒 Locked
                  </span>
                )}
              </li>
            ))}
        </ol>
      </div>
    </section>
  )
}
