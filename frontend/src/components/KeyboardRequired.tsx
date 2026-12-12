import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import Icon from './Icon'

/** A finger is the only pointer: no mouse or trackpad anywhere (phones, most tablets). */
const isTouchOnly = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches &&
  !window.matchMedia('(any-pointer: fine)').matches

/**
 * Shows the typing screen only where there is a physical keyboard. Browsers cannot see a keyboard, so this
 * guesses from the pointer. shortcut: a tablet with a keyboard but no mouse looks touch-only; the button
 * lets that person continue.
 */
export default function KeyboardRequired({ children }: { children: ReactNode }) {
  const [hasKeyboard, setHasKeyboard] = useState(() => !isTouchOnly())
  if (hasKeyboard) return children
  return (
    <section className="mx-auto max-w-md rounded-lg border border-border bg-surface px-6 py-10 text-center">
      <Icon name="keyboard" size={40} className="mx-auto text-accent" />
      <h1 className="mt-4 text-xl font-semibold">CodeKeys needs a physical keyboard</h1>
      <p className="mt-2 text-sm text-muted">
        You type real code here, symbols and all. Open CodeKeys on a computer, or connect a keyboard.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        <button type="button" onClick={() => setHasKeyboard(true)}
          className="rounded-md border border-border px-4 py-2 text-muted hover:text-text">
          I have a keyboard
        </button>
        <Link to="/leaderboard" className="rounded-md px-4 py-2 text-info underline underline-offset-2 hover:text-text">
          See the leaderboard
        </Link>
      </div>
    </section>
  )
}
