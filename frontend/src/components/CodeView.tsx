import { caret, charStatuses, type CharStatus, type EngineState } from '../engine/engine'

const statusClass: Record<CharStatus, string> = {
  pending: 'text-pending',
  correct: 'text-text',
  wrong: 'text-error bg-error/15 underline decoration-error',
}

function Caret() {
  return <span aria-hidden="true" className="absolute -left-px top-[0.15em] bottom-[0.15em] w-0.5 bg-accent animate-pulse" />
}

/** The code being typed: one span per target character, a caret, and a ↵ marker where Enter is needed. */
export default function CodeView({ state }: { state: EngineState }) {
  const statuses = charStatuses(state)
  const at = caret(state)
  return (
    <pre
      className="font-mono text-[22px] leading-relaxed whitespace-pre-wrap break-all bg-surface border border-border rounded-xl p-6"
      aria-label={state.target}
    >
      {Array.from(state.target, (ch, i) => (
        <span key={i} className={`relative ${statusClass[statuses[i]]}`}>
          {i === at && <Caret />}
          {ch === '\n' ? '↵\n' : ch}
        </span>
      ))}
      {at === state.target.length && (
        <span className="relative">
          <Caret />
        </span>
      )}
    </pre>
  )
}
