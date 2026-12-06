import { beforeEach, expect, test } from 'vitest'
import type { Result } from './engine/metrics'
import { isPassed, isUnlocked, loadProgress, recordResult } from './progress'

const result = (over: Partial<Result>): Result => ({
  wpm: 40,
  rawWpm: 42,
  accuracy: 95,
  errors: 1,
  backspaces: 0,
  timeMs: 1000,
  stars: 2,
  missedKeys: [],
  ...over,
})

beforeEach(() => localStorage.clear())

test('starts empty and survives corrupted storage', () => {
  expect(loadProgress()).toEqual({})
  localStorage.setItem('codekeys.progress.v1', '{not json')
  expect(loadProgress()).toEqual({})
  localStorage.setItem('codekeys.progress.v1', '[1,2]')
  expect(loadProgress()).toEqual({})
})

test('keeps the best result per lesson', () => {
  recordResult('git-a', result({ wpm: 50, accuracy: 92, stars: 1 }))
  recordResult('git-a', result({ wpm: 30, accuracy: 99, stars: 3 }))
  recordResult('git-a', result({ wpm: 10, accuracy: 50, stars: 0 }))
  expect(loadProgress()['git-a']).toEqual({ stars: 3, bestWpm: 50, bestAccuracy: 99 })
})

test('a failed run is remembered but does not pass the lesson', () => {
  const progress = recordResult('git-a', result({ accuracy: 80, stars: 0 }))
  expect(isPassed(progress, 'git-a')).toBe(false)
})

test('unlock: first lesson open, others need the previous lesson passed', () => {
  expect(isUnlocked({}, null)).toBe(true)
  expect(isUnlocked({}, 'git-a')).toBe(false)
  const progress = recordResult('git-a', result({ stars: 1, accuracy: 90 }))
  expect(isUnlocked(progress, 'git-a')).toBe(true)
})
