/**
 * Typing engine: pure functions, no React, no clock.
 * One EngineState = one item (a command, a line or a snippet) the user types.
 * Every function returns a new state; the old one is never changed.
 */

export const INDENT = 4

export type CharStatus = 'pending' | 'correct' | 'wrong'

export interface Entry {
  /** the character the user actually produced at this position */
  ch: string
  /** filled in by auto-indent, not typed by the user (free: not a keystroke) */
  auto: boolean
}

export interface EngineState {
  target: string
  entries: Entry[]
  autoIndent: boolean
  /** keys that produced characters (Tab counts once) */
  keystrokes: number
  /** keystrokes that did not match the target */
  errors: number
  backspaces: number
  /** expected character -> how often the user missed it */
  missedKeys: Record<string, number>
}

export function createEngine(target: string, opts: { autoIndent?: boolean } = {}): EngineState {
  return {
    target,
    entries: [],
    autoIndent: opts.autoIndent ?? true,
    keystrokes: 0,
    errors: 0,
    backspaces: 0,
    missedKeys: {},
  }
}

export const caret = (s: EngineState) => s.entries.length

export const isComplete = (s: EngineState) =>
  s.entries.length === s.target.length && s.entries.every((e, i) => e.ch === s.target[i])

/** true while the target position at `i` is part of the line's leading indentation */
function inLeadingIndent(target: string, i: number): boolean {
  const lineStart = target.lastIndexOf('\n', i - 1) + 1
  return /^ *$/.test(target.slice(lineStart, i + 1))
}

/** leading spaces of the line that starts at `i` */
function leadingSpaces(target: string, i: number): number {
  let n = 0
  while (target[i + n] === ' ') n++
  return n
}

function record(s: EngineState, produced: Entry[], correct: boolean, expected: string): EngineState {
  return {
    ...s,
    entries: [...s.entries, ...produced],
    keystrokes: s.keystrokes + 1,
    errors: correct ? s.errors : s.errors + 1,
    missedKeys: correct ? s.missedKeys : { ...s.missedKeys, [expected]: (s.missedKeys[expected] ?? 0) + 1 },
  }
}

/**
 * Handle one key. `key` is a single printable character, '\n' (Enter) or '\t' (Tab).
 * Input past the end of the target is ignored: the user must fix mistakes with Backspace.
 */
export function typeKey(s: EngineState, key: string): EngineState {
  const i = caret(s)
  if (i >= s.target.length) return s
  const expected = s.target[i]

  // Tab fills the indentation up to the next indent stop (or to the first non-space)
  if (key === '\t' && expected === ' ' && inLeadingIndent(s.target, i)) {
    const toStop = INDENT - (i - (s.target.lastIndexOf('\n', i - 1) + 1)) % INDENT
    const n = Math.min(toStop, leadingSpaces(s.target, i))
    return record(s, Array.from({ length: n }, () => ({ ch: ' ', auto: false })), true, expected)
  }

  const correct = key === expected
  let next = record(s, [{ ch: key, auto: false }], correct, expected)

  // auto-indent: after a correct Enter, fill the next line's leading spaces for free
  if (correct && key === '\n' && s.autoIndent) {
    const n = leadingSpaces(s.target, i + 1)
    next = { ...next, entries: [...next.entries, ...Array.from({ length: n }, () => ({ ch: ' ', auto: true }))] }
  }
  return next
}

/** Tab is a typing key only where the line expects indentation; anywhere else it moves focus as usual. */
export function wantsTab(s: EngineState): boolean {
  const i = caret(s)
  return s.target[i] === ' ' && inLeadingIndent(s.target, i)
}

const NAV_KEYS = new Set(['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/** The user tabbed to a link or button: these keys belong to it (follow, press, move on), not to the typing. */
export const isNavigating = (e: KeyboardEvent) =>
  NAV_KEYS.has(e.key) &&
  e.target instanceof Element &&
  e.target.closest('a, button, input, select, textarea, summary') !== null

/** Delete the last typed character. Auto-filled indentation goes together with the Enter before it. */
export function backspace(s: EngineState): EngineState {
  if (s.entries.length === 0) return s
  let end = s.entries.length
  while (end > 0 && s.entries[end - 1].auto) end--
  return { ...s, entries: s.entries.slice(0, end - 1), backspaces: s.backspaces + 1 }
}

/** Status of every target character, for rendering. */
export function charStatuses(s: EngineState): CharStatus[] {
  return Array.from(s.target, (ch, i) =>
    i >= s.entries.length ? 'pending' : s.entries[i].ch === ch ? 'correct' : 'wrong',
  )
}

/** Correct characters the user typed themselves (auto-indent excluded): the base for WPM. */
export const correctChars = (s: EngineState) =>
  s.entries.filter((e, i) => !e.auto && e.ch === s.target[i]).length

/** Characters the user produced themselves (auto-indent excluded): the base for raw WPM. */
export const typedChars = (s: EngineState) => s.entries.filter((e) => !e.auto).length

/** Map a keyboard event to what the engine expects, or null if the engine should ignore it. */
export function toEngineKey(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  if (e.key === 'Enter') return '\n'
  if (e.key === 'Tab') return '\t'
  return e.key.length === 1 ? e.key : null
}
