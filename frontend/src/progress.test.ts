import { expect, test } from 'vitest'
import { isPassed, isUnlocked, type Progress } from './progress'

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
