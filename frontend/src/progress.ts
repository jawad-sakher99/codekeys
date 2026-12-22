/**
 * Lesson progress, keyed by the lesson's stable key (e.g. "git-branches"), so a renamed or reordered lesson
 * keeps its progress. Accounts: from GET /progress. Guests: kept in this browser's localStorage, in the same
 * shape, until it moves to an account (see SessionProvider).
 */
import type { Result } from './engine/metrics'

export interface LessonProgress {
  stars: number
  bestWpm: number
  bestAccuracy: number
}

export type Progress = Record<string, LessonProgress>

const STORAGE_KEY = 'codekeys.progress.v1'
const MAX_WPM = 250 // the most the API accepts (backend schemas.py): one higher value would block the whole import

export function loadProgress(): Progress {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {} // corrupted or blocked storage: start fresh rather than crash
  }
}

/** Save a guest's finished lesson on top of `progress`; keeps the best stars, WPM and accuracy ever reached. */
export function recordResult(progress: Progress, key: string, result: Result): Progress {
  const old = progress[key]
  const next = {
    ...progress,
    [key]: {
      stars: Math.max(old?.stars ?? 0, result.stars),
      bestWpm: Math.max(old?.bestWpm ?? 0, Math.min(result.wpm, MAX_WPM)),
      bestAccuracy: Math.max(old?.bestAccuracy ?? 0, result.accuracy),
    },
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // storage full or disabled: the progress lasts for this visit only
  }
  return next
}

/** Called after the guest progress moved to an account. */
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
