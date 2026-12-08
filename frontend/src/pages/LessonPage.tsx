import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { errorText, useApi, type Lesson } from '../api'
import ResultsScreen from '../components/ResultsScreen'
import KeyboardRequired from '../components/KeyboardRequired'
import TypingScreen from '../components/TypingScreen'
import type { Result } from '../engine/metrics'
import { isUnlocked } from '../progress'
import { useSession } from '../session'

export default function LessonPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: lesson, error } = useApi<Lesson>(`/lessons/${id}`)
  const { progress, ready, user, saveResult } = useSession()
  const [result, setResult] = useState<{ lessonId: string; value: Result; saveError?: string } | null>(null)
  // bumping the key remounts TypingScreen with fresh state (Redo)
  const [run, setRun] = useState(0)

  if (error)
    return (
      <p role="alert" className="text-error">
        {error}. <Link to="/" className="text-info underline underline-offset-2 hover:text-text">Go home</Link>
      </p>
    )
  if (!lesson || !ready) return <p className="text-muted">Loading lesson…</p>

  const back = (
    <Link to={`/learn/${lesson.language}`} className="text-sm text-muted hover:text-text">
      ← All lessons
    </Link>
  )

  // checked once a result exists too, so saving the last result never flips the page to "locked"
  if (result?.lessonId !== id && !isUnlocked(progress, lesson.previous_lesson_key, user?.is_admin)) {
    return (
      <section>
        {back}
        <h1 className="mt-4 text-2xl font-semibold">{lesson.title} is locked</h1>
        <p className="mt-2 text-muted">Pass the previous lesson with at least 90% accuracy to open it.</p>
      </section>
    )
  }

  // a result belongs to one lesson: after "Next lesson" the new lesson starts on its typing screen
  if (result?.lessonId === id) {
    const next = lesson.next_lesson_id
    return (
      <section>
        {back}
        <h1 className="mt-4 mb-8 text-xl font-semibold">{lesson.title}</h1>
        {result.saveError && (
          <p role="alert" className="mb-6 text-center text-sm text-error">
            Not saved: {result.saveError}
          </p>
        )}
        {!user && (
          <p className="mb-6 text-center text-sm text-muted">
            Saved in this browser.{' '}
            <Link to="/register" className="text-info underline underline-offset-2 hover:text-text">
              Sign up
            </Link>{' '}
            to keep your progress and join the leaderboard.
          </p>
        )}
        <ResultsScreen
          result={result.value}
          onRedo={() => {
            setResult(null)
            setRun((n) => n + 1)
          }}
          onNext={next === null ? undefined : () => navigate(`/lesson/${next}`)}
        />
      </section>
    )
  }

  return (
    <section>
      <div className="max-w-3xl mx-auto mb-6">{back}</div>
      <KeyboardRequired>
        <TypingScreen
          key={`${id}-${run}`}
          title={lesson.title}
          items={lesson.items}
          onFinish={(value) => {
            setResult({ lessonId: id, value })
            saveResult(lesson, value).catch((e) =>
              setResult((r) => (r?.value === value ? { ...r, saveError: errorText(e) } : r)),
            )
          }}
        />
      </KeyboardRequired>
    </section>
  )
}
