import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Result } from '../engine/metrics'
import ResultsScreen from './ResultsScreen'

const base: Result = {
  wpm: 42,
  rawWpm: 45,
  accuracy: 96,
  errors: 2,
  backspaces: 3,
  timeMs: 30000,
  stars: 2,
  missedKeys: [[';', 2], ['\n', 1]],
}

test('shows numbers, stars and missed keys', () => {
  render(<ResultsScreen result={base} onRedo={vi.fn()} onNext={vi.fn()} />)
  expect(screen.getByText('42')).toBeInTheDocument()
  expect(screen.getByText('96%')).toBeInTheDocument()
  expect(screen.getByLabelText('2 of 3 stars')).toBeInTheDocument()
  expect(screen.getByText('Lesson passed')).toBeInTheDocument()
  expect(screen.getByText(';')).toBeInTheDocument()
  expect(screen.getByText('↵')).toBeInTheDocument()
})

test('below 90% the next lesson is locked and Enter redoes', () => {
  vi.useFakeTimers({ toFake: ['performance'] })
  const onRedo = vi.fn()
  const onNext = vi.fn()
  render(<ResultsScreen result={{ ...base, accuracy: 85, stars: 0 }} onRedo={onRedo} onNext={onNext} />)
  expect(screen.getByRole('button', { name: 'Next lesson' })).toBeDisabled()
  vi.advanceTimersByTime(1000)
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(onRedo).toHaveBeenCalledOnce()
  expect(onNext).not.toHaveBeenCalled()
})

afterEach(() => vi.useRealTimers())

test('an Enter right after the results appear is ignored (still typing the last line)', () => {
  vi.useFakeTimers({ toFake: ['performance'] })
  const onRedo = vi.fn()
  render(<ResultsScreen result={base} onRedo={onRedo} kind="test" />)
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(onRedo).not.toHaveBeenCalled()
  expect(screen.queryByText('Lesson passed')).not.toBeInTheDocument() // tests have no stars
  vi.advanceTimersByTime(1000)
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(onRedo).toHaveBeenCalledOnce()
})
