import { expect, test } from 'vitest'
import { fileName, highlight } from './syntax'

test('C++ gets keyword, string and type colours and the main.cpp tab', () => {
  const text = '#include <vector>\nstd::vector<int> v = {1};\nstd::cout << "hi";'
  const toks = highlight(text, 'cpp')
  const at = (word: string) => toks[text.indexOf(word)]
  expect(at('#include')).toBe('kw')
  expect(at('vector>')).toBe('type')
  expect(at('int')).toBe('type')
  expect(at('"hi"')).toBe('str')
  expect(at('v =')).toBeNull()
  expect(fileName('cpp')).toBe('main.cpp')
})

test('shell commands colour the program name and the flags', () => {
  const toks = highlight('git commit -m "x"', 'git')
  expect(toks[0]).toBe('kw')
  expect(toks[11]).toBe('type')
  expect(toks[14]).toBe('str')
})
