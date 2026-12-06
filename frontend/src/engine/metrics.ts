import { correctChars, type EngineState } from './engine'

/** WPM convention: 5 characters = 1 word. */
const words = (chars: number) => chars / 5
const minutes = (ms: number) => ms / 60000

export const wpm = (chars: number, ms: number) => (ms > 0 ? Math.round(words(chars) / minutes(ms)) : 0)

/** % of keystrokes that were right; fixed typos still count as errors. */
export const accuracy = (keystrokes: number, errors: number) =>
  keystrokes > 0 ? Math.round(((keystrokes - errors) / keystrokes) * 1000) / 10 : 100

/** 1 star >= 90% (lesson passed), 2 >= 95%, 3 >= 98%. */
export const starsFor = (acc: number) => (acc >= 98 ? 3 : acc >= 95 ? 2 : acc >= 90 ? 1 : 0)

export const PASS_ACCURACY = 90

/**
 * Stopwatch with pause, as plain data. Time is passed in (`now`), never read here.
 * The lesson pauses it while the explanation card shows, so that time never counts toward WPM.
 */
export interface Stopwatch {
  startedAt: number | null
  accumulated: number
}

export const newStopwatch = (): Stopwatch => ({ startedAt: null, accumulated: 0 })

export const startWatch = (w: Stopwatch, now: number): Stopwatch =>
  w.startedAt === null ? { ...w, startedAt: now } : w

export const pauseWatch = (w: Stopwatch, now: number): Stopwatch =>
  w.startedAt === null ? w : { startedAt: null, accumulated: w.accumulated + now - w.startedAt }

export const elapsed = (w: Stopwatch, now: number) =>
  w.accumulated + (w.startedAt === null ? 0 : now - w.startedAt)

export interface Result {
  wpm: number
  rawWpm: number
  accuracy: number
  errors: number
  backspaces: number
  timeMs: number
  stars: number
  /** most-missed expected keys first */
  missedKeys: [string, number][]
}

/** Combine the items of one lesson (or test) into the numbers shown on the results screen. */
export function summarize(items: EngineState[], timeMs: number): Result {
  const sum = (f: (s: EngineState) => number) => items.reduce((n, s) => n + f(s), 0)
  const keystrokes = sum((s) => s.keystrokes)
  const errors = sum((s) => s.errors)
  const missed: Record<string, number> = {}
  for (const s of items) for (const [k, n] of Object.entries(s.missedKeys)) missed[k] = (missed[k] ?? 0) + n
  const acc = accuracy(keystrokes, errors)
  return {
    wpm: wpm(sum(correctChars), timeMs),
    // raw counts every keystroke, including typos deleted later
    rawWpm: wpm(keystrokes, timeMs),
    accuracy: acc,
    errors,
    backspaces: sum((s) => s.backspaces),
    timeMs,
    stars: starsFor(acc),
    missedKeys: Object.entries(missed).toSorted((a, b) => b[1] - a[1]),
  }
}
