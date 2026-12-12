import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Result } from '../engine/metrics'
import TypingScreen from './TypingScreen'

let t = 0
beforeEach(() => {
  t = 0
  vi.spyOn(performance, 'now').mockImplementation(() => t)
})
afterEach(() => vi.restoreAllMocks())

const typed = () => document.querySelector('pre')?.textContent
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))
const typeText = (text: string) => [...text].forEach((ch) => press(ch === '\n' ? 'Enter' : ch))

const items = [
  { text: 'ab', explanation: 'First explanation.' },
  { text: 'cd', explanation: 'Second explanation.' },
]

test('explanation shows after each item and its time does not count', () => {
  const onFinish = vi.fn<(r: Result) => void>()
  render(<TypingScreen language="git" title="Test" items={items} onFinish={onFinish} />)

  typeText('a')
  t = 1000
  typeText('b')
  expect(screen.getByText('First explanation.')).toBeInTheDocument()

  t = 60000 // a long read of the explanation card: must not count
  press('Enter')
  expect(screen.queryByText('First explanation.')).not.toBeInTheDocument()
  expect(screen.getByText('2/2')).toBeInTheDocument()

  t = 61000
  typeText('cd')
  t = 90000
  press('Enter')

  expect(onFinish).toHaveBeenCalledOnce()
  const result = onFinish.mock.calls[0][0]
  expect(result.timeMs).toBe(2000)
  expect(result.accuracy).toBe(100)
  expect(result.stars).toBe(3)
})

test('typos count, Backspace fixes them, Esc restarts', () => {
  const onFinish = vi.fn()
  render(<TypingScreen language="git" title="Test" items={items} onFinish={onFinish} />)
  typeText('ax')
  expect(screen.queryByText('First explanation.')).not.toBeInTheDocument()
  press('Backspace')
  typeText('b')
  expect(screen.getByText('First explanation.')).toBeInTheDocument()
  expect(screen.getByText('66.7%')).toBeInTheDocument()

  press('Escape')
  expect(screen.queryByText('First explanation.')).not.toBeInTheDocument()
  expect(screen.getByText('100%')).toBeInTheDocument()
})

test('keys with Ctrl are ignored', () => {
  render(<TypingScreen language="git" title="Test" items={items} onFinish={vi.fn()} />)
  act(() => void fireEvent.keyDown(window, { key: 'a', ctrlKey: true }))
  typeText('ab')
  expect(screen.getByText('First explanation.')).toBeInTheDocument()
})

test('keyboard users are never trapped: Tab outside indentation and keys on a focused link are not typed', () => {
  render(
    <>
      <a href="/elsewhere">Elsewhere</a>
      <TypingScreen language="git" title="Test" items={items} onFinish={vi.fn()} />
    </>,
  )
  const before = typed()
  // Tab where no indentation is expected: left to the browser (moves focus), not typed
  expect(fireEvent.keyDown(window, { key: 'Tab' })).toBe(true) // true = default not prevented
  // Enter / Space on a link the user tabbed to: they follow or press it, the lesson does not see them
  const link = screen.getByRole('link', { name: 'Elsewhere' })
  link.focus()
  expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(true)
  expect(fireEvent.keyDown(link, { key: ' ' })).toBe(true)
  expect(typed()).toBe(before)
  // a printable key goes back to typing
  act(() => void fireEvent.keyDown(link, { key: 'a' }))
  expect(document.activeElement).not.toBe(link)
})

test('wpm shows a dash for the first 2 seconds, then the real number', () => {
  render(<TypingScreen language="git" title="Test" items={[{ text: 'abcdefghij', explanation: 'x' }]} onFinish={vi.fn()} />)
  typeText('abc')
  expect(screen.getByText('—')).toBeInTheDocument()
  t = 2500
  typeText('d')
  expect(screen.queryByText('—')).not.toBeInTheDocument()
})
