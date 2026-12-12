import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync('src/index.css', 'utf8')
const block = (selector: string) => {
  const m = css.match(new RegExp(`${selector.replace(/[[\]']/g, (c) => `\\${c}`)}[^{]*\\{([^}]*)\\}`))
  return Object.fromEntries([...(m?.[1] ?? '').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((x) => [x[1], x[2]]))
}
const themes = { dark: block("[data-theme='dark']"), light: block("[data-theme='light']") }

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].toSorted((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// [text token, background token]: every pair the UI actually draws
const PAIRS: [string, string][] = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'accent-tint'],
  ['muted', 'bg'], ['muted', 'surface'], ['muted', 'surface-2'],
  ['pending', 'surface'], ['pending', 'surface-2'],
  ['accent', 'bg'], ['accent', 'surface'], ['accent', 'surface-2'],
  ['accent-fg', 'accent'],
  ['error', 'bg'], ['error', 'surface'], ['error', 'error-bg'],
  ['success', 'bg'], ['success', 'surface'],
  ['warn', 'surface'],
  ['syn-keyword', 'surface'], ['syn-string', 'surface'], ['syn-type', 'surface'],
  ['syn-keyword', 'surface-2'], ['syn-string', 'surface-2'], ['syn-type', 'surface-2'],
]

for (const [name, t] of Object.entries(themes)) {
  test(`${name} theme: every text pair is at least 4.5:1 (WCAG AA)`, () => {
    const low = PAIRS.map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: ratio(t[fg], t[bg]) })).filter((p) => p.ratio < 4.5)
    expect(low).toEqual([])
  })
}
