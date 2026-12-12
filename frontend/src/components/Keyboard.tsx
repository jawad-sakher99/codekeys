import { useEffect, useState } from 'react'
import { idForEvent, keyFor, ROWS } from '../lib/keyboard'

/**
 * On-screen keyboard (decorative: the real keyboard does the typing). `next` is the character to type next,
 * or null when the next key is Backspace (a typo is waiting to be fixed). It lights the key, and Shift when needed.
 */
export default function Keyboard({ next, fix }: { next: string | null; fix: boolean }) {
  const [pressed, setPressed] = useState<Set<string>>(new Set())

  useEffect(() => {
    const set = (down: boolean) => (e: KeyboardEvent) =>
      setPressed((p) => {
        const n = new Set(p)
        if (down) n.add(idForEvent(e))
        else n.delete(idForEvent(e))
        return n
      })
    const down = set(true)
    const up = set(false)
    const clear = () => setPressed(new Set())
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])

  const need = fix ? { key: 'Backspace', shift: false } : next === null ? null : keyFor(next)
  return (
    <div aria-hidden="true" data-testid="keyboard" className="select-none rounded-xl border border-border bg-surface p-2 sm:p-3 space-y-1 sm:space-y-1.5">
      {ROWS.map((r, i) => (
        <div key={i} className="flex justify-center gap-1 sm:gap-1.5">
          {r.map((k) => {
            const isNext = need !== null && (need.key === k.id || (need.shift && k.id.startsWith('Shift')))
            return (
              <kbd
                key={k.id}
                data-key={k.id}
                data-next={isNext || undefined}
                data-pressed={pressed.has(k.id) || undefined}
                style={{ flexGrow: k.w ?? 1, flexBasis: 0 }}
                className="key grid h-6 sm:h-9 min-w-0 place-items-center rounded-md border border-border bg-surface-2 font-mono text-[9px] sm:text-xs text-muted data-[next=true]:border-accent data-[next=true]:bg-accent data-[next=true]:text-accent-fg data-[pressed=true]:translate-y-0.5 data-[pressed=true]:bg-accent-tint data-[pressed=true]:data-[next=true]:bg-accent"
              >
                {k.label}
              </kbd>
            )
          })}
        </div>
      ))}
    </div>
  )
}
