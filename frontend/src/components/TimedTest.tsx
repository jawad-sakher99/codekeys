import { useEffect, useRef, useState, type ReactNode } from 'react'
import { backspace, createEngine, isComplete, isNavigating, toEngineKey, typeKey, wantsTab, type EngineState } from '../engine/engine'
import { summarize, type Result } from '../engine/metrics'
import { useTouchOnly } from '../lib/prefs'
import EditorWindow, { MissedKeys, Stat } from './EditorWindow'

/** WPM over the first second or two is meaningless, so it shows a dash. */
const MIN_WPM_MS = 2000

interface Props {
  items: string[]
  language: string
  durationMs: number
  /** shown at the top of the phone layout (the page's own controls are behind the full-screen view) */
  controls?: ReactNode
  /** Called on the first key: the moment the clock starts. */
  onStart?: () => void
  onFinish: (result: Result) => void
}

/**
 * A timed test: the clock starts on the first key and never pauses. Each line ends with Enter, which
 * moves straight to the next line (no explanation cards). When time is up, whatever was typed counts.
 */
export default function TimedTest({ items, language, durationMs, controls, onStart, onFinish }: Props) {
  const [engines, setEngines] = useState<EngineState[]>(() => items.map((t) => createEngine(`${t}\n`)))
  const [index, setIndex] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const finished = useRef(false)
  const touch = useTouchOnly()

  const timeUp = startedAt !== null && now - startedAt >= durationMs

  useEffect(() => {
    if (timeUp && !finished.current) {
      finished.current = true
      // time is exactly the test length: the clock never pauses
      onFinish(summarize(engines.slice(0, index + 1), durationMs))
    }
  }, [timeUp, engines, index, durationMs, onFinish])

  useEffect(() => {
    if (startedAt === null) return
    const id = setInterval(() => setNow(performance.now()), 100)
    return () => clearInterval(id)
  }, [startedAt])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (finished.current || isNavigating(e)) return
      // the 100 ms tick may not have noticed yet: a key after the time is up ends the test instead of counting
      if (startedAt !== null && performance.now() - startedAt >= durationMs) {
        e.preventDefault() // no page scroll on Space, no focus jump on Tab
        return setNow(performance.now())
      }
      const cur = engines[index]
      let next: EngineState
      if (e.key === 'Backspace') next = backspace(cur)
      else if (e.key === 'Tab' && !wantsTab(cur)) return // no indentation here: Tab leaves the typing area
      else {
        const key = toEngineKey(e)
        if (key === null) return
        next = typeKey(cur, key)
      }
      e.preventDefault()
      // a focused button (e.g. "30s") would still be clicked by Space on keyup: typing owns the keyboard now
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      const t = performance.now()
      if (startedAt === null) {
        setStartedAt(t)
        onStart?.()
      }
      setNow(t)
      setEngines(engines.map((s, i) => (i === index ? next : s)))
      if (isComplete(next) && index < engines.length - 1) setIndex(index + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engines, index, startedAt, durationMs, onStart])

  const elapsedMs = startedAt === null ? 0 : Math.min(durationMs, now - startedAt)
  const live = summarize(engines.slice(0, index + 1), elapsedMs)
  const left = Math.ceil((durationMs - elapsedMs) / 1000)

  return (
    <section className="w-full max-w-3xl mx-auto">
      <EditorWindow
        language={language}
        mobile={touch}
        controls={controls}
        state={engines[index]}
        status={
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            <Stat label="wpm" value={elapsedMs < MIN_WPM_MS ? '—' : live.wpm} accent />
            <Stat label="acc" value={`${live.accuracy}%`} />
            <div className="flex gap-1.5">
              <dt>time left</dt>
              <dd className="text-text" aria-label={`${left} seconds left`}>
                {left}s
              </dd>
            </div>
            <MissedKeys missed={live.missedKeys} />
          </dl>
        }
      >
        <ol aria-label="Next lines" className="mt-4 space-y-1 px-4 font-mono text-base sm:text-lg text-pending">
          {items.slice(index + 1, index + 3).map((t, i) => (
            <li key={index + 1 + i} className="truncate">
              {t}
            </li>
          ))}
        </ol>
      </EditorWindow>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <div className="bar h-full bg-accent" style={{ width: `${(elapsedMs / durationMs) * 100}%` }} />
      </div>
      <p className="mt-6 text-center text-xs text-muted">
        {startedAt === null ? 'Start typing to begin · the clock never pauses · Enter ends each line' : ''}
      </p>
    </section>
  )
}
