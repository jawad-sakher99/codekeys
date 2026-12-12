import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import TouchKeyboard from './TouchKeyboard'
import TypingScreen from './TypingScreen'

let keys: string[] = []
const listen = (e: KeyboardEvent) => keys.push(e.key)
beforeEach(() => {
  keys = []
  window.addEventListener('keydown', listen)
})
afterEach(() => {
  window.removeEventListener('keydown', listen)
  vi.unstubAllGlobals()
})

const qKey = () => document.querySelector('[data-key="q"]')!
const lit = () => [...document.querySelectorAll('[data-next]')].map((k) => k.getAttribute('data-key'))
const tap = (name: string) => fireEvent.pointerDown(screen.getByRole('button', { name }))

test('a tap sends the same keydown a physical key sends', () => {
  render(<TouchKeyboard next={null} fix={false} />)
  tap('Space')
  tap('Enter')
  tap('Backspace')
  tap('Tab')
  expect(keys).toEqual([' ', 'Enter', 'Backspace', 'Tab'])
})

test('Shift is one-shot, and the layer toggle shows the symbols', () => {
  render(<TouchKeyboard next={null} fix={false} />)
  tap('Shift')
  expect(screen.getByRole('button', { name: 'Shift, on' })).toHaveAttribute('aria-pressed', 'true')
  expect(qKey()).toHaveTextContent('Q')
  fireEvent.pointerDown(qKey())
  expect(qKey()).toHaveTextContent('q') // back to lower case after one key
  tap('123, numbers and symbols')
  tap('left brace')
  tap('backslash')
  tap('ABC, letters')
  expect(keys).toEqual(['Q', '{', '\\'])
})

test('the keys are real buttons, at least 44px tall, never focused, and the phone keyboard is not summoned', () => {
  render(<TouchKeyboard next={null} fix={false} />)
  const buttons = screen.getAllByRole('button')
  expect(buttons.every((b) => b.className.includes('h-11') && b.tabIndex === -1)).toBe(true)
  expect(document.querySelector('input, textarea, [contenteditable]')).toBeNull()
  // the pointerdown default is prevented, so the key never takes focus or starts a text selection
  expect(fireEvent.pointerDown(buttons[0])).toBe(false)
})

test('it lights the layer key, Shift, the key itself, or Backspace, whichever comes next', () => {
  const { rerender } = render(<TouchKeyboard next="a" fix={false} />)
  expect(lit()).toEqual(['a'])
  rerender(<TouchKeyboard next="{" fix={false} />)
  expect(lit()).toEqual(['Layer']) // the symbols layer first
  rerender(<TouchKeyboard next="A" fix={false} />)
  expect(lit()).toEqual(['Shift'])
  rerender(<TouchKeyboard next="a" fix />)
  expect(lit()).toEqual(['Backspace'])
})

test('on a touch-only device the typing screen shows the phone keyboard, and tapping types and scores', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('pointer: coarse') && !q.includes('any-pointer'), addEventListener() {}, removeEventListener() {} }))
  const onFinish = vi.fn()
  render(<TypingScreen language="git" title="Phone" items={[{ text: 'ab', explanation: 'Explains ab.' }]} onFinish={onFinish} />)
  expect(screen.getByTestId('touch-keyboard')).toBeInTheDocument()
  expect(screen.queryByText(/needs a physical keyboard/)).not.toBeInTheDocument()
  act(() => void tap('a'))
  act(() => void tap('b'))
  expect(screen.getByText('Explains ab.')).toBeInTheDocument()
  expect(screen.getByText(/tap/)).toBeInTheDocument()
  act(() => void tap('Enter'))
  expect(onFinish).toHaveBeenCalledOnce()
  expect(onFinish.mock.calls[0][0].accuracy).toBe(100)
})
