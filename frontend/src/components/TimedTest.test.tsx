import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import TimedTest from './TimedTest'

beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] }))
afterEach(() => vi.useRealTimers())

const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))
const typeText = (text: string) => [...text].forEach(press)

test('Enter moves straight to the next line, and time-up ends the test with what was typed', () => {
  const onFinish = vi.fn()
  render(<TimedTest language="git" items={['ab', 'cd', 'ef']} durationMs={30_000} onFinish={onFinish} />)
  expect(screen.getByText(/Start typing to begin/)).toBeInTheDocument()

  typeText('ab')
  press('Enter')
  // no explanation card in between: the second line is already on screen
  expect(document.querySelector('pre')?.getAttribute('aria-label')).toBe('cd\n')
  typeText('cx') // one error on the second line, unfinished

  act(() => void vi.advanceTimersByTime(29_000))
  expect(onFinish).not.toHaveBeenCalled()
  expect(screen.getByLabelText('1 seconds left')).toBeInTheDocument()

  act(() => void vi.advanceTimersByTime(1_100))
  expect(onFinish).toHaveBeenCalledTimes(1)
  const result = onFinish.mock.calls[0][0]
  // a, b, Enter, c are right; x is wrong. The clock never paused: the time is the full 30 s.
  expect(result).toMatchObject({ timeMs: 30_000, errors: 1, accuracy: 80, wpm: Math.round(4 / 5 / 0.5) })

  typeText('zzz') // keys after the end are ignored
  expect(onFinish).toHaveBeenCalledTimes(1)
})

test('the clock does not start before the first key', () => {
  const onFinish = vi.fn()
  render(<TimedTest language="git" items={['ab']} durationMs={30_000} onFinish={onFinish} />)
  act(() => void vi.advanceTimersByTime(60_000))
  expect(onFinish).not.toHaveBeenCalled()
  expect(screen.getByLabelText('30 seconds left')).toBeInTheDocument()
})

test('a key in the gap after time is up (before the next tick) ends the test and does not count', () => {
  vi.useRealTimers()
  vi.useFakeTimers({ toFake: ['performance'] }) // the 100 ms tick never fires here: only keys move the clock
  const onFinish = vi.fn()
  const onStart = vi.fn()
  render(<TimedTest language="git" items={['ab']} durationMs={30_000} onStart={onStart} onFinish={onFinish} />)
  press('a')
  expect(onStart).toHaveBeenCalledTimes(1)
  act(() => void vi.advanceTimersByTime(30_050))
  press('b')
  expect(onFinish).toHaveBeenCalledTimes(1)
  expect(onFinish.mock.calls[0][0]).toMatchObject({ timeMs: 30_000, errors: 0, wpm: Math.round(1 / 5 / 0.5) })
  expect(onStart).toHaveBeenCalledTimes(1)
})
