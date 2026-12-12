import { useState } from 'react'
import { sendKey } from '../lib/keyboard'
import { idFor, layerFor, touchRows, type Layer, type TouchKey } from '../lib/touchKeys'

interface Props {
  /** the character to type next (lights its key, and the Shift or 123/ABC key when needed) */
  next: string | null
  /** a typo is waiting: Backspace is next */
  fix: boolean
}

/**
 * Phone keyboard: a letters layer and a symbols layer, one-shot Shift. Keys are real buttons that are never focused
 * (tabIndex -1, no focus on tap), so the phone's own keyboard stays closed. A tap sends the same keydown a physical key would.
 */
export default function TouchKeyboard({ next, fix }: Props) {
  const [layer, setLayer] = useState<Layer>('letters')
  const [shifted, setShifted] = useState(false)
  const [down, setDown] = useState<string | null>(null)

  const need = next === null ? null : layerFor(next)
  const lit = (k: TouchKey) => {
    if (fix) return k.id === 'Backspace'
    if (need === null) return false
    if (need.layer !== layer) return k.id === 'Layer'
    if (need.shift && !shifted) return k.id === 'Shift'
    return next !== null && k.id === idFor(next)
  }

  function tap(k: TouchKey) {
    if (k.id === 'Layer') {
      setLayer(layer === 'letters' ? 'symbols' : 'letters')
      setShifted(false)
    } else if (k.id === 'Shift') setShifted(!shifted)
    else if (k.send !== undefined) {
      sendKey(k.send)
      setShifted(false) // one-shot: the next key is shifted, then it is over
    }
  }

  return (
    <div role="group" aria-label="On-screen keyboard" data-testid="touch-keyboard"
      className="touch-keys space-y-1.5 border-t border-border bg-surface px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
      {touchRows(layer, shifted).map((row, i) => (
        <div key={i} className="flex gap-1">
          {row.map((k) => (
            <button
              key={k.id}
              type="button"
              tabIndex={-1}
              aria-label={k.name}
              aria-pressed={k.id === 'Shift' ? shifted : undefined}
              data-key={k.id}
              data-next={lit(k) || undefined}
              data-pressed={down === k.id || undefined}
              style={{ flexGrow: k.w, flexBasis: 0 }}
              className="key h-11 min-w-0 rounded-md border border-border bg-surface-2 font-mono text-base text-text data-[next=true]:border-accent data-[next=true]:bg-accent data-[next=true]:text-accent-fg data-[pressed=true]:bg-accent-tint data-[pressed=true]:data-[next=true]:bg-accent data-[pressed=true]:translate-y-0.5 aria-pressed:border-accent aria-pressed:bg-accent-tint"
              onPointerDown={(e) => {
                e.preventDefault() // no focus, no text selection, no long-press menu
                setDown(k.id)
                tap(k)
              }}
              onPointerUp={() => setDown(null)}
              onPointerCancel={() => setDown(null)}
              onPointerLeave={() => setDown(null)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.detail === 0 && tap(k)} // a click without a pointer = keyboard or assistive tech
              onContextMenu={(e) => e.preventDefault()}
            >
              {k.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
