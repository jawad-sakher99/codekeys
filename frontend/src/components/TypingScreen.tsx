import { useCallback, useEffect, useState } from 'react'
import { backspace, createEngine, isComplete, isNavigating, toEngineKey, typeKey, wantsTab, type EngineState } from '../engine/engine'
import { elapsed, newStopwatch, pauseWatch, startWatch, summarize, type Result } from '../engine/metrics'
import type { Item } from '../api'
import CodeView from './CodeView'

type Phase = 'typing' | 'explain'

interface Props {
  title: string
  items: Item[]
  onFinish: (result: Result) => void
}

const fresh = (items: Item[]) => items.map((it) => createEngine(it.text))

/**
 * Runs one lesson: type each item, read its explanation, press Enter for the next.
 * The stopwatch is paused while the explanation shows, so that time never counts toward WPM.
 */
export default function TypingScreen({ title, items, onFinish }: Props) {
  const [engines, setEngines] = useState<EngineState[]>(() => fresh(items))
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('typing')
  const [watch, setWatch] = useState(newStopwatch)
  const [now, setNow] = useState(() => performance.now())

  const restart = useCallback(() => {
    setEngines(fresh(items))
    setIndex(0)
    setPhase('typing')
    setWatch(newStopwatch())
  }, [items])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const t = performance.now()
      if (e.key === 'Escape') return restart()
      if (isNavigating(e)) return

      if (phase === 'explain') {
        if (e.key !== 'Enter') return
        e.preventDefault()
        if (index === items.length - 1) return onFinish(summarize(engines, elapsed(watch, t)))
        setIndex(index + 1)
        setPhase('typing')
        setWatch(startWatch(watch, t)) // resume
        return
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
      e.preventDefault() // keep Tab, Space and ' from moving focus or scrolling
      // a focused link or button would still be activated by Space on keyup: typing owns the keyboard now
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      setEngines(engines.map((s, i) => (i === index ? next : s)))
      let w = startWatch(watch, t) // first keystroke starts the clock
      if (isComplete(next)) {
        w = pauseWatch(w, t)
        setPhase('explain')
      }
      setWatch(w)
      setNow(t)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engines, index, phase, watch, items.length, onFinish, restart])

  // re-render the live timer while the clock runs
  useEffect(() => {
    if (watch.startedAt === null) return
    const id = setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [watch.startedAt])

  const live = summarize(engines.slice(0, index + 1), elapsed(watch, Math.max(now, watch.startedAt ?? 0)))
  const seconds = Math.floor(live.timeMs / 1000)

  return (
    <section className="w-full max-w-3xl mx-auto">
      <div className="flex items-baseline justify-between gap-4 mb-4 text-sm">
        <h1 className="font-semibold text-text">{title}</h1>
        <dl className="flex gap-5 font-mono text-muted">
          <div className="flex gap-1.5">
            <dt>item</dt>
            <dd className="text-text">
              {index + 1}/{items.length}
            </dd>
          </div>
          <div className="flex gap-1.5">
            <dt>wpm</dt>
            <dd className="text-accent">{live.wpm}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>acc</dt>
            <dd className="text-text">{live.accuracy}%</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>time</dt>
            <dd className="text-text">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </dd>
          </div>
        </dl>
      </div>

      <CodeView state={engines[index]} />

      <div aria-live="polite" className="min-h-28 mt-4">
        {phase === 'explain' && (
          <div className="border border-border border-l-4 border-l-info bg-surface rounded-lg px-5 py-4">
            <p className="text-text">{items[index].explanation}</p>
            <p className="mt-2 text-sm text-muted">
              Timer paused · press <kbd className="font-mono text-info">Enter ↵</kbd> to continue
            </p>
          </div>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-muted">
        {watch.startedAt === null && phase === 'typing' && index === 0 && engines[0].entries.length === 0
          ? 'Start typing to begin · '
          : ''}
        <kbd className="font-mono">Esc</kbd> restart
      </p>
    </section>
  )
}
