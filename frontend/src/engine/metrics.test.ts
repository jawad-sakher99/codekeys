import { describe, expect, test } from 'vitest'
import { backspace, createEngine, typeKey, type EngineState } from './engine'
import { accuracy, elapsed, newStopwatch, pauseWatch, startWatch, starsFor, summarize, wpm } from './metrics'

const typeAll = (s: EngineState, keys: string) => [...keys].reduce(typeKey, s)

describe('metrics', () => {
  test('wpm: 5 chars = 1 word', () => {
    expect(wpm(50, 60000)).toBe(10)
    expect(wpm(50, 0)).toBe(0)
  })

  test('accuracy rounds to one decimal and is 100 with no keystrokes', () => {
    expect(accuracy(3, 1)).toBe(66.7)
    expect(accuracy(0, 0)).toBe(100)
  })

  test('stars thresholds 90 / 95 / 98', () => {
    expect([89.9, 90, 94.9, 95, 97.9, 98, 100].map(starsFor)).toEqual([0, 1, 1, 2, 2, 3, 3])
  })

  test('stopwatch does not count paused time', () => {
    let w = startWatch(newStopwatch(), 1000)
    w = pauseWatch(w, 3000) // typed 2s
    expect(elapsed(w, 10000)).toBe(2000) // explanation card showing: frozen
    w = startWatch(w, 10000) // Enter resumes
    expect(elapsed(w, 11000)).toBe(3000)
  })

  test('start and pause are idempotent', () => {
    const w = startWatch(newStopwatch(), 0)
    expect(startWatch(w, 500)).toBe(w)
    const p = pauseWatch(w, 100)
    expect(pauseWatch(p, 900)).toBe(p)
  })

  test('summarize combines items; raw wpm counts deleted typos', () => {
    const a = typeAll(createEngine('abcde'), 'abcde')
    let b = typeAll(createEngine('abcde'), 'abx')
    b = typeAll(backspace(b), 'cde')
    const r = summarize([a, b], 60000)
    expect(r.wpm).toBe(2) // 10 correct chars
    expect(r.rawWpm).toBe(2) // 11 keystrokes -> 2.2 -> 2
    expect(r.errors).toBe(1)
    expect(r.backspaces).toBe(1)
    expect(r.accuracy).toBe(90.9)
    expect(r.stars).toBe(1)
    expect(r.missedKeys).toEqual([['c', 1]])
  })
})
