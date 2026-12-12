import { expect, test } from 'vitest'
import { idFor, layerFor, touchRows } from './touchKeys'

const sent = (layer: 'letters' | 'symbols', shifted = false) =>
  new Set(touchRows(layer, shifted).flat().map((k) => k.send))

test('every symbol the lessons use is on the letters or the symbols layer', () => {
  const needed = [...'{}[]()<>;:\'"`|&$#@!~^%*-+=/\\_.,?0123456789abcdefghijklmnopqrstuvwxyz ']
  const all = new Set([...sent('letters'), ...sent('symbols')])
  expect(needed.filter((c) => !all.has(c))).toEqual([])
  for (const k of ['Enter', 'Tab', 'Backspace']) expect(all.has(k)).toBe(true)
})

test('both layers have 5 rows, so the keyboard never changes height', () => {
  expect(touchRows('letters', false)).toHaveLength(5)
  expect(touchRows('symbols', false)).toHaveLength(5)
})

test('Shift upper-cases the letters only', () => {
  const upper = sent('letters', true)
  expect(upper.has('A') && upper.has('Z') && !upper.has('a')).toBe(true)
  expect(upper.has('1') && upper.has('-')).toBe(true) // digits and punctuation do not change
  expect(touchRows('letters', true)[3][0].name).toBe('Shift, on')
  expect(sent('symbols', true)).toEqual(sent('symbols', false))
})

test('layerFor says which layer and whether Shift a character needs', () => {
  expect(layerFor('a')).toEqual({ layer: 'letters', shift: false })
  expect(layerFor('A')).toEqual({ layer: 'letters', shift: true })
  expect(layerFor('7')).toEqual({ layer: 'letters', shift: false })
  expect(layerFor('{').layer).toBe('symbols')
  expect(layerFor('\\').layer).toBe('symbols')
  expect(layerFor('\n').layer).toBe('letters')
  expect(layerFor(' ').layer).toBe('letters')
  expect(idFor('A')).toBe('a')
})
