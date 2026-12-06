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

const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))
const typeText = (text: string) => [...text].forEach((ch) => press(ch === '\n' ? 'Enter' : ch))

const items = [
  { text: 'ab', explanation: 'First explanation.' },
  { text: 'cd', explanation: 'Second explanation.' },
]

test('explanation shows after each item and its time does not count', () => {
  const onFinish = vi.fn<(r: Result) => void>()
  render(<TypingScreen title="Test" items={items} onFinish={onFinish} />)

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
  render(<TypingScreen title="Test" items={items} onFinish={onFinish} />)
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
  render(<TypingScreen title="Test" items={items} onFinish={vi.fn()} />)
  act(() => void fireEvent.keyDown(window, { key: 'a', ctrlKey: true }))
  typeText('ab')
  expect(screen.getByText('First explanation.')).toBeInTheDocument()
})
