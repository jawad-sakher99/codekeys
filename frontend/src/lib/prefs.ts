import { useCallback, useState } from 'react'

export type Theme = 'dark' | 'light'

/** The theme on <html>, set before first paint by public/theme-init.js (saved choice, else the OS preference). */
export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('codekeys-theme', next)
    } catch {
      // private mode: the choice just lasts for this visit
    }
    setTheme(next)
  }, [theme])
  return [theme, toggle]
}

const KEYBOARD_KEY = 'codekeys-keyboard'

/** Whether the on-screen keyboard shows; saved per browser. */
export function useKeyboardVisible(): [boolean, () => void] {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(KEYBOARD_KEY) !== 'hidden'
    } catch {
      return true
    }
  })
  const toggle = useCallback(() => {
    try {
      localStorage.setItem(KEYBOARD_KEY, visible ? 'hidden' : 'shown')
    } catch {
      // not saved: only this visit
    }
    setVisible(!visible)
  }, [visible])
  return [visible, toggle]
}
