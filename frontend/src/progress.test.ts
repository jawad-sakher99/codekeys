import { beforeEach, expect, test } from 'vitest'
import type { Result } from './engine/metrics'
import { clearProgress, isPassed, isUnlocked, loadProgress, recordResult, type Progress } from './progress'

beforeEach(() => localStorage.clear())

const progress: Progress = {
  'git-a': { stars: 1, bestWpm: 40, bestAccuracy: 90 },
  'git-b': { stars: 0, bestWpm: 30, bestAccuracy: 80 },
}

test('a lesson is passed with at least one star', () => {
  expect(isPassed(progress, 'git-a')).toBe(true)
  expect(isPassed(progress, 'git-b')).toBe(false)
  expect(isPassed(progress, 'git-z')).toBe(false)
})

test('unlock: first lesson open, others need the previous lesson passed, admins open all', () => {
  expect(isUnlocked({}, null)).toBe(true)
  expect(isUnlocked({}, 'git-a')).toBe(false)
  expect(isUnlocked(progress, 'git-a')).toBe(true)
  expect(isUnlocked(progress, 'git-b')).toBe(false)
  expect(isUnlocked(progress, 'git-b', true)).toBe(true)
})

const result = (wpm: number, accuracy: number, stars: number): Result => ({
  wpm, accuracy, stars, rawWpm: wpm, errors: 1, backspaces: 0, timeMs: 1000, missedKeys: [],
})

test('guest storage starts empty and survives corrupted data', () => {
  expect(loadProgress()).toEqual({})
  for (const bad of ['{not json', '[1,2]', 'null']) {
    localStorage.setItem('codekeys.progress.v1', bad)
    expect(loadProgress()).toEqual({})
  }
})

test('a guest keeps the best result per lesson, until it is cleared', () => {
  recordResult(loadProgress(), 'git-a', result(50, 92, 1))
  recordResult(loadProgress(), 'git-a', result(30, 99, 3))
  recordResult(loadProgress(), 'git-a', result(10, 50, 0))
  expect(loadProgress()).toEqual({ 'git-a': { stars: 3, bestWpm: 50, bestAccuracy: 99 } })
  clearProgress()
  expect(loadProgress()).toEqual({})
})

test('a guest WPM above what the API accepts is capped, so the import is not refused', () => {
  expect(recordResult({}, 'git-a', result(400, 100, 3))['git-a'].bestWpm).toBe(250)
})
