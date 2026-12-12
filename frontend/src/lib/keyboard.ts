/** US QWERTY layout for the on-screen keyboard, and which key (and Shift) a character needs. */
export interface KeyDef {
  id: string
  label: string
  /** width in key units */
  w?: number
}

const row = (s: string): KeyDef[] => [...s].map((c) => ({ id: c, label: c.toUpperCase() }))

export const ROWS: KeyDef[][] = [
  [...[...'`1234567890-='].map((c) => ({ id: c, label: c })), { id: 'Backspace', label: 'Bksp', w: 2 }],
  [{ id: 'Tab', label: 'Tab', w: 1.5 }, ...row('qwertyuiop'), ...[...'[]\\'].map((c) => ({ id: c, label: c, w: c === '\\' ? 1.5 : 1 }))],
  [{ id: 'CapsLock', label: 'Caps', w: 1.75 }, ...row('asdfghjkl'), ...[...";'"].map((c) => ({ id: c, label: c })), { id: 'Enter', label: 'Enter', w: 2.25 }],
  [{ id: 'ShiftLeft', label: 'Shift', w: 2.25 }, ...row('zxcvbnm'), ...[...',./'].map((c) => ({ id: c, label: c })), { id: 'ShiftRight', label: 'Shift', w: 2.75 }],
  [{ id: ' ', label: 'Space', w: 8 }],
]

const SHIFTED = '~!@#$%^&*()_+{}|:"<>?'
const BASE = "`1234567890-=[]\\;',./"
// shifted symbol -> unshifted key: ~ ! @ # $ % ^ & * ( ) _ + { } | : " < > ?
const SHIFT_TO_BASE: Record<string, string> = {}
{
  const pairs = '~`!1@2#3$4%5^6&7*8(9)0_-+={[}]|\\:;"\'<,>.?/'
  for (let i = 0; i < pairs.length; i += 2) SHIFT_TO_BASE[pairs[i]] = pairs[i + 1]
}

export interface Needed {
  key: string
  shift: boolean
}

/** The key id (a KeyDef.id) a character is typed with, and whether Shift is held. null for anything not on the board. */
export function keyFor(ch: string): Needed | null {
  if (ch === '\n') return { key: 'Enter', shift: false }
  if (ch === '\t') return { key: 'Tab', shift: false }
  if (ch === ' ') return { key: ' ', shift: false }
  if (ch.length !== 1) return null
  if (SHIFTED.includes(ch)) return { key: SHIFT_TO_BASE[ch], shift: true }
  if (ch >= 'A' && ch <= 'Z') return { key: ch.toLowerCase(), shift: true }
  if ((ch >= 'a' && ch <= 'z') || BASE.includes(ch)) return { key: ch, shift: false }
  return null
}

/** Map a KeyboardEvent to a KeyDef id (for the press animation). */
export function idForEvent(e: KeyboardEvent): string {
  if (e.key === 'Shift') return e.location === 2 ? 'ShiftRight' : 'ShiftLeft'
  return e.key.length === 1 ? (SHIFT_TO_BASE[e.key] ?? e.key.toLowerCase()) : e.key
}
