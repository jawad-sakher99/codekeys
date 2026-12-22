import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useApi, type Language, type LessonSummary } from '../api'
import Icon from '../components/Icon'
import SignUpPrompt from '../components/SignUpPrompt'
import Stars from '../components/Stars'
import { isPassed, isUnlocked } from '../progress'
import { isLanguageLocked, useSession } from '../session'

const LEVELS: Record<number, string> = { 1: 'Symbols', 2: 'Commands', 3: 'Lines', 4: 'Snippets' }
const ROW = 104 // px per lesson row
const CARD = 184 // extra height under the current lesson for its card
const SWING = 22 // how far (in % of the width) a node leans left or right
const LEAN = [0, 1, 0, -1]

interface Stats {
  languages: { slug: string; best_test_wpm: number | null }[]
  missed_keys: [string, number][]
  streak_days: number
}

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone

const showKey = (k: string) => (k === '\n' ? '↵' : k === ' ' ? '␣' : k === '\t' ? '⇥' : k)

export default function LessonListPage() {
  const { slug = '' } = useParams()
  const { progress, ready, user } = useSession()
  const locked = isLanguageLocked(user, slug)
  const { data: lessons, error: lessonsError } = useApi<LessonSummary[]>(locked ? null : `/languages/${slug}/lessons`)
  const { data: languages, error: languagesError } = useApi<Language[]>('/languages')
  const { data: stats } = useApi<Stats>(user && `/stats?tz=${encodeURIComponent(TZ)}`)
  const name = languages?.find((l) => l.slug === slug)?.name ?? slug
  // a locked language's lessons are never requested, so a wrong slug shows up as missing from the languages
  const lockedError = languagesError ?? (languages && !languages.some((l) => l.slug === slug) ? 'Language not found' : undefined)
  const error = locked ? lockedError : lessonsError
  const [chosenLevel, setChosenLevel] = useState<number | null>(null)

  if (error)
    return (
      <p role="alert" className="text-error">
        {error}. <Link to="/" className="text-info underline underline-offset-2 hover:text-text">Go home</Link>
      </p>
    )
  if (!ready || !(locked ? languages : lessons)) return <p className="text-muted">Loading lessons…</p>

  const languageTabs = (
    <nav aria-label="Languages" className="flex gap-2 overflow-x-auto pb-1">
      {languages?.map((l) => (
        <Link
          key={l.slug}
          to={`/learn/${l.slug}`}
          aria-current={l.slug === slug ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 text-sm ${
            l.slug === slug ? 'border-accent bg-accent text-accent-fg font-semibold' : 'border-border text-muted hover:text-text'
          }`}
        >
          {isLanguageLocked(user, l.slug) && <Icon name="lock" size={14} className="mr-1.5" />}
          {l.name}
        </Link>
      ))}
    </nav>
  )

  if (!lessons)
    return (
      <section>
        {languageTabs}
        <h1 className="mt-8 mb-6 flex items-center gap-3 font-mono text-3xl font-semibold">
          <Icon name="lock" size={26} /> {name}
        </h1>
        <SignUpPrompt next={`/learn/${slug}`} />
      </section>
    )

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
  const shown = rows.filter((r) => r.lesson.level === level)
  const bestTest = stats?.languages.find((l) => l.slug === slug)?.best_test_wpm ?? null
  const starCount = rows.reduce((n, r) => n + r.stars, 0)

  // vertical centre of each node; the current lesson's row is taller, it holds the card
  const heights = shown.map((r) => ROW + (r.lesson.key === current?.lesson.key ? CARD : 0))
  const placed = shown.map((r, i) => {
    const top = heights.slice(0, i).reduce((a, b) => a + b, 0)
    return { ...r, isCurrent: r.lesson.key === current?.lesson.key, top, cy: top + ROW / 2, x: 50 + LEAN[i % LEAN.length] * SWING }
  })
  const height = heights.reduce((a, b) => a + b, 0)

  return (
    <section>
      {languageTabs}

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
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
        <div className="bar h-full bg-accent" style={{ width: `${(passed / lessons.length) * 100}%` }} />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_16rem]">
        <div>
          <nav aria-label="Levels" className="flex gap-2 overflow-x-auto">
            {levels.map((lv) => (
              <button
                key={lv}
                onClick={() => setChosenLevel(lv)}
                aria-current={lv === level ? 'true' : undefined}
                className={`min-h-11 whitespace-nowrap rounded-md border px-4 text-sm ${
                  lv === level ? 'border-text text-text' : 'border-border text-muted hover:text-text'
                }`}
              >
                <span className="font-mono text-xs mr-2">L{lv}</span>
                {LEVELS[lv] ?? `Level ${lv}`}
              </button>
            ))}
          </nav>

          <div className="relative mx-auto mt-6 max-w-md" style={{ height }}>
            <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
              {placed.slice(1).map((p, k) => {
                const a = placed[k]
                const mid = (a.cy + p.cy) / 2
                return (
                  <path
                    key={p.lesson.id}
                    d={`M${a.x},${a.cy} C${a.x},${mid} ${p.x},${mid} ${p.x},${p.cy}`}
                    fill="none"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray={isPassed(progress, a.lesson.key) ? undefined : '3 6'}
                    className={isPassed(progress, a.lesson.key) ? 'stroke-accent' : 'stroke-border'}
                  />
                )
              })}
            </svg>
            <ol>
              {placed.map(({ lesson, unlocked, stars, isCurrent, top, x }) => {
                const side = x > 50 ? 'right-[calc(100%-var(--x)+2.5rem)] left-0 text-right' : 'left-[calc(var(--x)+2.5rem)] right-0'
                const size = isCurrent ? 'size-[4.5rem]' : 'size-14'
                return (
                  <li key={lesson.id} className="absolute inset-x-0" style={{ top, height: ROW + (isCurrent ? CARD : 0), ['--x' as string]: `${x}%` }}>
                    <div className="absolute top-[52px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%` }}>
                      {!unlocked ? (
                        <span
                          role="img"
                          aria-label={`${lesson.title} is locked`}
                          className={`${size} grid place-items-center rounded-full border border-dashed border-border bg-surface-2 text-muted`}
                        >
                          <Icon name="lock" size={22} />
                        </span>
                      ) : isCurrent ? (
                        <span className={`${size} grid place-items-center rounded-full border-4 border-accent bg-surface text-accent`}>
                          <Icon name="play" size={28} filled />
                        </span>
                      ) : (
                        <Link
                          to={`/lesson/${lesson.id}`}
                          aria-label={`${stars ? 'Redo' : 'Start'} ${lesson.title}`}
                          className={`${size} grid place-items-center rounded-full ${
                            stars ? 'bg-accent text-accent-fg' : 'border-2 border-accent bg-surface text-accent'
                          }`}
                        >
                          <Icon name={stars ? 'check' : 'play'} size={26} filled={!stars} />
                        </Link>
                      )}
                    </div>
                    {!isCurrent && (
                    <div className={`absolute top-[52px] -translate-y-1/2 ${side}`}>
                      <p className={`font-medium leading-tight ${unlocked ? '' : 'text-muted'}`}>{lesson.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        <span className="font-mono">{lesson.position}</span> · {lesson.item_count} lines
                      </p>
                      {unlocked && stars > 0 && <Stars count={stars} className="size-4 mt-1" />}
                    </div>
                    )}
                    {isCurrent && (
                      <div className="absolute inset-x-0 z-10 rounded-xl border border-border bg-surface p-4" style={{ top: 100, height: CARD - 12 }}>
                        <p className="text-xs text-muted">
                          Lesson <span className="font-mono">{lesson.position}</span> · up next
                        </p>
                        <p className="mt-1 text-lg font-semibold leading-tight">{lesson.title}</p>
                        <p className="mt-1 text-sm text-muted">{lesson.item_count} lines</p>
                        <Link
                          to={`/lesson/${lesson.id}`}
                          aria-label={`Start ${lesson.title}`}
                          className="mt-3 inline-flex min-h-11 items-center rounded-md bg-accent px-5 font-semibold text-accent-fg hover:brightness-110"
                        >
                          Start
                        </Link>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </div>
        </div>

        <aside aria-label="Your stats" className="lg:border-l lg:border-border lg:pl-8">
          <h2 className="font-semibold">Your {name} stats</h2>
          <dl className="mt-3 divide-y divide-border text-sm">
            <div className="flex items-baseline justify-between py-2.5">
              <dt className="text-muted">Best 60s test</dt>
              <dd className="font-mono text-lg">{bestTest === null ? '–' : `${bestTest} wpm`}</dd>
            </div>
            <div className="flex items-baseline justify-between py-2.5">
              <dt className="text-muted">Streak</dt>
              <dd className="font-mono text-lg">{stats ? `${stats.streak_days} ${stats.streak_days === 1 ? 'day' : 'days'}` : '–'}</dd>
            </div>
            <div className="flex items-baseline justify-between py-2.5">
              <dt className="text-muted">Lessons passed</dt>
              <dd className="font-mono text-lg">
                {passed}/{lessons.length}
              </dd>
            </div>
            <div className="flex items-baseline justify-between py-2.5">
              <dt className="text-muted">Stars</dt>
              <dd className="font-mono text-lg">
                {starCount}/{lessons.length * 3}
              </dd>
            </div>
          </dl>
          {stats && stats.missed_keys.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm text-muted">Most-missed keys, all languages</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {stats.missed_keys.slice(0, 6).map(([key, n]) => (
                  <li key={key} className="flex items-center gap-1">
                    <kbd className="min-w-8 rounded-md border border-b-4 border-border bg-surface-2 px-2 py-0.5 text-center font-mono text-sm">
                      {showKey(key)}
                    </kbd>
                    <span className="text-xs text-muted">×{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
