/**
 * Lesson progress from GET /progress, keyed by the lesson's stable key (e.g. "git-branches"),
 * so a renamed or reordered lesson keeps its progress. The site needs a login, so it always comes from the API.
 */
export interface LessonProgress {
  stars: number
  bestWpm: number
  bestAccuracy: number
}

export type Progress = Record<string, LessonProgress>

/** A lesson is passed with at least 1 star (>= 90% accuracy). */
export const isPassed = (progress: Progress, key: string) => (progress[key]?.stars ?? 0) >= 1

/** The first lesson is always open; every other one opens when the lesson before it is passed. Admins open all. */
export const isUnlocked = (progress: Progress, previousKey: string | null, admin = false) =>
  admin || previousKey === null || isPassed(progress, previousKey)
