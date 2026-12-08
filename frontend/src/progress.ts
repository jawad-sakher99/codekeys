/**
 * Guest progress, kept in localStorage and keyed by the lesson's stable key (e.g. "git-branches"),
 * so a renamed or reordered lesson keeps its progress. Logged-in users get the same shape from GET /progress.
 */
import type { Result } from './engine/metrics'

export interface LessonProgress {
  stars: number
  bestWpm: number
  bestAccuracy: number
}

export type Progress = Record<string, LessonProgress>

const STORAGE_KEY = 'codekeys.progress.v1'

export function loadProgress(): Progress {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {} // corrupted or blocked storage: start fresh rather than crash
  }
}

/** Save a finished lesson; keeps the best stars, WPM and accuracy ever reached. */
export function recordResult(key: string, result: Result): Progress {
  const progress = loadProgress()
  const old = progress[key]
  progress[key] = {
    stars: Math.max(old?.stars ?? 0, result.stars),
    bestWpm: Math.max(old?.bestWpm ?? 0, result.wpm),
    bestAccuracy: Math.max(old?.bestAccuracy ?? 0, result.accuracy),
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // storage full or disabled: the result is still shown, it just is not remembered
  }
  return progress
}

/** Called after the guest progress was copied to an account. */
export function clearProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // storage disabled: nothing to clear
  }
}

/** A lesson is passed with at least 1 star (>= 90% accuracy). */
export const isPassed = (progress: Progress, key: string) => (progress[key]?.stars ?? 0) >= 1

/** The first lesson is always open; every other one opens when the lesson before it is passed. Admins open all. */
export const isUnlocked = (progress: Progress, previousKey: string | null, admin = false) =>
  admin || previousKey === null || isPassed(progress, previousKey)
