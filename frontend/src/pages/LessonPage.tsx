import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useApi, type Lesson } from '../api'
import ResultsScreen from '../components/ResultsScreen'
import TypingScreen from '../components/TypingScreen'
import type { Result } from '../engine/metrics'
import { isUnlocked, loadProgress, recordResult } from '../progress'

export default function LessonPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: lesson, error } = useApi<Lesson>(`/lessons/${id}`)
  const [result, setResult] = useState<{ lessonId: string; value: Result } | null>(null)
  // bumping the key remounts TypingScreen with fresh state (Redo)
  const [run, setRun] = useState(0)

  if (error) return <p className="text-error">{error}</p>
  if (!lesson) return <p className="text-muted">Loading lesson…</p>

  const back = (
    <Link to={`/learn/${lesson.language}`} className="text-sm text-muted hover:text-text">
      ← All lessons
    </Link>
  )

  if (!isUnlocked(loadProgress(), lesson.previous_lesson_key)) {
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
      <TypingScreen
        key={`${id}-${run}`}
        title={lesson.title}
        items={lesson.items}
        onFinish={(value) => {
          recordResult(lesson.key, value)
          setResult({ lessonId: id, value })
        }}
      />
    </section>
  )
}
