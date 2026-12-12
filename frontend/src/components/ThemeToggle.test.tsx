import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import ThemeToggle from './ThemeToggle'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = 'dark'
})

test('the toggle switches the theme on <html> and remembers it', () => {
  render(<ThemeToggle />)
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(localStorage.getItem('codekeys-theme')).toBe('light')
  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('codekeys-theme')).toBe('dark')
})

test('theme-init.js picks the saved theme, else the OS preference', () => {
  const code = readFileSync('public/theme-init.js', 'utf8')
  const run = (saved: string | null, osDark: boolean) => {
    localStorage.clear()
    if (saved) localStorage.setItem('codekeys-theme', saved)
    window.matchMedia = (() => ({ matches: osDark })) as unknown as typeof window.matchMedia
    new Function(code)()
    return document.documentElement.dataset.theme
  }
  expect(run(null, true)).toBe('dark')
  expect(run(null, false)).toBe('light')
  expect(run('light', true)).toBe('light')
  expect(run('nonsense', false)).toBe('light')
})
