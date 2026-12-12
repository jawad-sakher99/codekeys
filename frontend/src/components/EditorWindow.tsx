import { useEffect, type ReactNode } from 'react'
import { caret, charStatuses, type EngineState } from '../engine/engine'
import { fileName, highlight, type Tok } from '../lib/syntax'
import { keyFor, sendKey } from '../lib/keyboard'
import Icon from './Icon'
import Keyboard from './Keyboard'
import TouchKeyboard from './TouchKeyboard'
import { useKeyboardVisible } from '../lib/prefs'

const tokClass: Record<NonNullable<Tok>, string> = {
  kw: 'text-syn-keyword',
  str: 'text-syn-string',
  type: 'text-syn-type',
}

/** The code being typed, as an editor buffer: numbered lines, the current line lit, a block cursor on the next char. */
export function CodeView({ state, language }: { state: EngineState; language: string }) {
  const statuses = charStatuses(state)
  const at = caret(state)
  const toks = highlight(state.target, language)
  // split the characters into lines; a line keeps its trailing newline so the text stays equal to the target
  const lines: number[][] = [[]]
  for (let i = 0; i < state.target.length; i++) {
    lines[lines.length - 1].push(i)
    if (state.target[i] === '\n' && i < state.target.length - 1) lines.push([])
  }
  const cursorLine = at >= state.target.length ? lines.length - 1 : lines.findIndex((l) => l.includes(at))

  return (
    <pre className="code-lines font-mono text-base sm:text-xl leading-8 whitespace-pre-wrap break-all py-4 overflow-x-hidden" aria-label={state.target}>
      {lines.map((idx, n) => (
        <div key={n} className="code-line" data-current={n === cursorLine}>
          <span>
            {idx.map((i) => {
              const ch = state.target[i]
              const st = statuses[i]
              const cls =
                i === at
                  ? 'cursor'
                  : st === 'wrong'
                    ? 'typo'
                    : st === 'correct'
                      ? (toks[i] ? tokClass[toks[i]!] : 'text-text')
                      : 'text-pending'
              return (
                <span key={i} className={cls}>
                  {ch === '\n' ? '↵\n' : ch}
                </span>
              )
            })}
            {at === state.target.length && n === lines.length - 1 && <span className="cursor"> </span>}
          </span>
        </div>
      ))}
    </pre>
  )
}

interface Props {
  language: string
  state: EngineState
  /** the status bar: stat items, laid out by the caller */
  status: ReactNode
  /** explanation card etc. shown between the editor and the keyboard */
  children?: ReactNode
  /** phone layout: the whole screen, code on top, touch keyboard at the bottom */
  mobile?: boolean
  /** shown in the phone top bar (e.g. the test's language and length pills) */
  controls?: ReactNode
}

/** File tab + code + status bar, with the explanation slot and the (hideable) keyboard under it. */
export default function EditorWindow({ language, state, status, children, mobile = false, controls }: Props) {
  const [showKeys, toggleKeys] = useKeyboardVisible()
  useEffect(() => {
    if (!mobile) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden' // the page behind the full-screen typing view must not scroll
    return () => {
      document.body.style.overflow = before
    }
  }, [mobile])
  const at = caret(state)
  const wrong = state.entries.some((e, i) => e.ch !== state.target[i])
  const done = at >= state.target.length && !wrong
  const next = done || wrong ? null : (state.target[at] ?? null)
  // a character the board cannot show (not on a US layout) lights nothing
  const lit = next !== null && keyFor(next) ? next : null
  if (mobile)
    return (
      <div className="fixed inset-0 z-30 flex h-dvh flex-col bg-bg">
        <div className="flex items-center border-b border-border pr-1">
          <button type="button" onClick={() => window.history.back()} aria-label="Back" className="grid size-11 place-items-center text-muted">
            <Icon name="back" size={22} />
          </button>
          <span className="flex-1 truncate font-mono text-sm">{fileName(language)}</span>
          <button type="button" onClick={() => sendKey('Escape')} className="min-h-11 px-3 text-sm text-muted">
            Restart
          </button>
        </div>
        {controls && <div className="border-b border-border px-2 py-1">{controls}</div>}
        <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
          <CodeView state={state} language={language} />
        </div>
        {/* the explanation sits between the code and the keyboard, so it never pushes the keyboard off screen */}
        {children && <div className="max-h-[35%] shrink-0 overflow-y-auto px-2 py-1 empty:hidden">{children}</div>}
        <div className="border-t border-border bg-bg px-3 py-1.5 font-mono text-xs text-muted">{status}</div>
        <TouchKeyboard next={done || wrong ? null : (state.target[at] ?? null)} fix={wrong} />
      </div>
    )
  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-bg pr-2">
          <div className="flex items-center gap-2 border-r border-border bg-surface px-4 py-2.5 font-mono text-sm">
            <Icon name="file" size={16} className="text-muted" />
            {fileName(language)}
          </div>
          <button
            type="button"
            onClick={toggleKeys}
            aria-pressed={showKeys}
            className="flex min-h-11 items-center gap-2 rounded-md px-3 text-sm text-muted hover:text-text"
          >
            <Icon name="keyboard" size={18} />
            <span>{showKeys ? 'Hide keyboard' : 'Show keyboard'}</span>
          </button>
        </div>
        <CodeView state={state} language={language} />
        <div className="border-t border-border bg-bg px-4 py-2 font-mono text-xs sm:text-sm text-muted">{status}</div>
      </div>
      {children}
      {showKeys && (
        <div className="mt-3">
          <Keyboard next={lit} fix={wrong} />
        </div>
      )}
    </div>
  )
}

/** One label/value pair in the status bar. */
export function Stat({ label, value, accent = false }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="flex gap-1.5">
      <dt>{label}</dt>
      <dd className={accent ? 'text-accent' : 'text-text'}>{value}</dd>
    </div>
  )
}

const showKey = (k: string) => (k === '\n' ? '↵' : k === ' ' ? '␣' : k === '\t' ? '⇥' : k)

/** The three keys missed most so far. */
export function MissedKeys({ missed }: { missed: [string, number][] }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt>missed</dt>
      <dd className="flex gap-1">
        {missed.length === 0 ? (
          <span className="text-text">none</span>
        ) : (
          missed.slice(0, 3).map(([k, n]) => (
            <span key={k} className="rounded border border-border px-1 text-text">
              {showKey(k)}
              <span className="text-muted">×{n}</span>
            </span>
          ))
        )}
      </dd>
    </div>
  )
}
