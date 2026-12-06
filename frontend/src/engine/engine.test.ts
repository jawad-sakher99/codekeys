import { describe, expect, test } from 'vitest'
import { backspace, caret, charStatuses, correctChars, createEngine, isComplete, toEngineKey, typeKey, wantsTab, type EngineState } from './engine'

const typeAll = (s: EngineState, keys: string) => [...keys].reduce(typeKey, s)

describe('typing engine', () => {
  test('correct input completes the item', () => {
    const s = typeAll(createEngine('git status'), 'git status')
    expect(isComplete(s)).toBe(true)
    expect(s.errors).toBe(0)
    expect(correctChars(s)).toBe(10)
  })

  test('wrong key is marked, counted and recorded as missed', () => {
    const s = typeAll(createEngine('a;b'), 'a:')
    expect(charStatuses(s)).toEqual(['correct', 'wrong', 'pending'])
    expect(s.errors).toBe(1)
    expect(s.missedKeys).toEqual({ ';': 1 })
  })

  test('backspace fixes the char but the error still counts', () => {
    let s = typeAll(createEngine('ab'), 'ax')
    s = typeAll(backspace(s), 'b')
    expect(isComplete(s)).toBe(true)
    expect(s.errors).toBe(1)
    expect(s.backspaces).toBe(1)
  })

  test('input past the end is ignored; item not complete with errors', () => {
    const s = typeAll(createEngine('ab'), 'xbz')
    expect(caret(s)).toBe(2)
    expect(isComplete(s)).toBe(false)
  })

  test('backspace on empty state does nothing', () => {
    const s = createEngine('a')
    expect(backspace(s)).toBe(s)
  })

  test('Enter auto-indents the next line for free', () => {
    const s = typeAll(createEngine('if x:\n    y'), 'if x:\n')
    expect(caret(s)).toBe(10)
    expect(s.keystrokes).toBe(6)
    expect(isComplete(typeKey(s, 'y'))).toBe(true)
  })

  test('backspace removes auto-indent together with the Enter', () => {
    const s = backspace(typeAll(createEngine('a\n    b'), 'a\n'))
    expect(caret(s)).toBe(1)
  })

  test('without auto-indent, Tab fills one indent level', () => {
    const s = typeAll(createEngine('a\n        b', { autoIndent: false }), 'a\n\t')
    expect(caret(s)).toBe(6)
    expect(typeAll(s, '\tb').errors).toBe(0)
    expect(isComplete(typeAll(s, '\tb'))).toBe(true)
  })

  test('Tab outside indentation is an error', () => {
    const s = typeKey(createEngine('a b'), '\t')
    expect(s.errors).toBe(1)
    expect(s.missedKeys).toEqual({ a: 1 })
  })

  test('symbols are typed like any other char', () => {
    const code = ['{}[]()<>;:', "'", '"', '`|&$#@!~^%*-+=/', '\\'].join('')
    expect(isComplete(typeAll(createEngine(code), code))).toBe(true)
  })
})

const ev = (key: string, mods: Partial<KeyboardEvent> = {}) =>
  ({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods }) as KeyboardEvent

test('keyboard events map to engine keys; shortcuts and named keys are ignored', () => {
  expect(toEngineKey(ev('a'))).toBe('a')
  expect(toEngineKey(ev('Enter'))).toBe('\n')
  expect(toEngineKey(ev('Tab'))).toBe('\t')
  expect(toEngineKey(ev('Shift'))).toBeNull()
  expect(toEngineKey(ev('ArrowLeft'))).toBeNull()
  expect(toEngineKey(ev('c', { ctrlKey: true }))).toBeNull() // Ctrl+C must not type a "c"
  expect(toEngineKey(ev('v', { metaKey: true }))).toBeNull()
})

test('Tab is a typing key only where the line expects indentation', () => {
  const s = createEngine('if x:\n    y', { autoIndent: false })
  expect(wantsTab(s)).toBe(false) // start of "if"
  const atIndent = [...'if x:\n'].reduce(typeKey, s)
  expect(wantsTab(atIndent)).toBe(true)
  expect(wantsTab(typeKey(atIndent, '\t'))).toBe(false) // indentation filled: next is "y"
})
