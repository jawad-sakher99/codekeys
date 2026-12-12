import { useEffect } from 'react'
import { isNavigating } from '../engine/engine'
import { PASS_ACCURACY, type Result } from '../engine/metrics'
import Stars from './Stars'

interface Props {
  result: Result
  onRedo: () => void
  /** omitted when there is no next lesson */
  onNext?: () => void
  /** a timed test has no stars and no pass/fail */
  kind?: 'lesson' | 'test'
}

const showKey = (k: string) => (k === '\n' ? '↵' : k === ' ' ? '␣' : k === '\t' ? '⇥' : k)

export default function ResultsScreen({ result, onRedo, onNext, kind = 'lesson' }: Props) {
  const passed = result.accuracy >= PASS_ACCURACY
  const seconds = Math.round(result.timeMs / 1000)

  // keyboard: Enter = next lesson (if passed) or redo
  useEffect(() => {
    const shownAt = performance.now()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Enter' || isNavigating(e)) return
      // an Enter still being typed when a timed test ends must not skip its results
      if (performance.now() - shownAt < 800) return
      if (passed && onNext) onNext()
      else onRedo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [passed, onNext, onRedo])

  const details: [string, string | number][] = [
    ['raw wpm', result.rawWpm],
    ['errors', result.errors],
    ['backspaces', result.backspaces],
    ['time', `${seconds}s`],
  ]

  return (
    <section className="w-full max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end gap-x-14 gap-y-6">
        <div>
          <p className="text-sm text-muted">wpm</p>
          <p className="font-mono text-7xl text-accent leading-none">{result.wpm}</p>
        </div>
        <div>
          <p className="text-sm text-muted">accuracy</p>
          <p className="font-mono text-7xl text-text leading-none">{result.accuracy}%</p>
        </div>
        {kind === 'lesson' && (
          <div className="pb-1">
            <p>
              <Stars count={result.stars} />
            </p>
            <p className={`text-sm ${passed ? 'text-accent' : 'text-error'}`}>
              {passed ? 'Lesson passed' : `Reach ${PASS_ACCURACY}% accuracy to pass`}
            </p>
          </div>
        )}
      </div>

      <dl className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {details.map(([label, value]) => (
          <div key={label} className="bg-surface border border-border rounded-lg px-4 py-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-mono text-xl">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8">
        <h2 className="text-sm text-muted">Most-missed keys</h2>
        {result.missedKeys.length === 0 ? (
          <p className="mt-2 text-sm">None. Clean run.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {result.missedKeys.slice(0, 8).map(([key, n]) => (
              <li key={key} className="flex items-center gap-1.5">
                <kbd className="font-mono min-w-9 text-center px-2 py-1 rounded-md bg-surface-2 border border-border border-b-4">
                  {showKey(key)}
                </kbd>
                <span className="text-xs text-muted">×{n}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-10 flex gap-3">
        <button
          onClick={onRedo}
          className="px-5 py-2.5 rounded-lg border border-border bg-surface hover:bg-surface-2 font-medium"
        >
          {kind === 'test' ? 'New test' : 'Redo'}
        </button>
        {onNext && (
          <button
            onClick={onNext}
            disabled={!passed}
            className="px-5 py-2.5 rounded-lg bg-accent text-accent-fg font-semibold hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next lesson
          </button>
        )}
      </div>
    </section>
  )
}
