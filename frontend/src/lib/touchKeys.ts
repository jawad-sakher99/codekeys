/** Phone keyboard layers: pure data, so the layout and Shift are unit-tested without a browser. */
export type Layer = 'letters' | 'symbols'

export interface TouchKey {
  /** what Keyboard highlights: the character (letters lower case), or Shift, Layer, Enter, Tab, Backspace, space */
  id: string
  label: string
  /** accessible name (symbols need one: a screen reader would say nothing useful for "{") */
  name: string
  /** the `key` of the keyboard event this key sends; absent for Shift and the layer toggle */
  send?: string
  /** relative width */
  w: number
}

const NAMES: Record<string, string> = {
  '{': 'left brace', '}': 'right brace', '[': 'left bracket', ']': 'right bracket', '(': 'left parenthesis',
  ')': 'right parenthesis', '<': 'less than', '>': 'greater than', ';': 'semicolon', ':': 'colon',
  "'": 'single quote', '"': 'double quote', '`': 'backtick', '|': 'pipe', '&': 'ampersand', $: 'dollar',
  '#': 'hash', '@': 'at', '!': 'exclamation mark', '~': 'tilde', '^': 'caret', '%': 'percent', '*': 'asterisk',
  '-': 'minus', '+': 'plus', '=': 'equals', '/': 'slash', '\\': 'backslash', _: 'underscore', '.': 'dot',
  ',': 'comma', '?': 'question mark',
}

const chars = (s: string, shift = false): TouchKey[] =>
  [...s].map((c) => {
    const out = shift ? c.toUpperCase() : c
    return { id: c, label: out, name: NAMES[c] ?? out, send: out, w: 1 }
  })

const key = (id: string, label: string, name: string, w: number, send?: string): TouchKey => ({ id, label, name, send, w })
const shift = (on: boolean) => key('Shift', '⇧', on ? 'Shift, on' : 'Shift', 1.5)
const back = key('Backspace', '⌫', 'Backspace', 1.5, 'Backspace')
const tab = key('Tab', '→', 'Tab', 1.3, 'Tab')
const enter = key('Enter', '↵', 'Enter', 1.6, 'Enter')
const space = key(' ', 'space', 'Space', 4, ' ')

/** The rows of a layer. `shifted` only changes the letters (one-shot Shift). */
export function touchRows(layer: Layer, shifted: boolean): TouchKey[][] {
  const bottom = (toggle: TouchKey) => [toggle, tab, space, ...chars('-.'), enter]
  if (layer === 'letters')
    return [
      chars('1234567890'),
      chars('qwertyuiop', shifted),
      chars('asdfghjkl', shifted),
      [shift(shifted), ...chars('zxcvbnm', shifted), back],
      bottom(key('Layer', '123', '123, numbers and symbols', 1.5)),
    ]
  return [
    chars('1234567890'),
    chars('{}[]()<>;:'),
    chars('\'"`|&$#@!~'),
    [...chars('^%*+=/\\_,?'), back],
    bottom(key('Layer', 'ABC', 'ABC, letters', 1.5)),
  ]
}

/** Which layer a character is typed on, and whether it needs Shift there. */
export function layerFor(ch: string): { layer: Layer; shift: boolean } {
  if (ch >= 'A' && ch <= 'Z') return { layer: 'letters', shift: true }
  const onLetters = touchRows('letters', false).flat().some((k) => k.send === ch) || ch === '\n' || ch === '\t'
  return { layer: onLetters ? 'letters' : 'symbols', shift: false }
}

/** The id of the key that types `ch` (letters are lower case on the board). */
export const idFor = (ch: string) => (ch === '\n' ? 'Enter' : ch === '\t' ? 'Tab' : ch.toLowerCase())
