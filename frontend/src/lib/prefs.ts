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

/**
 * A finger is the only pointer (phones, most tablets): the typing screens then draw a phone-style keyboard.
 * Decided once per page load. A physical keyboard still works on such a device: it types through the same keydown.
 */
export const isTouchOnly = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches &&
  !window.matchMedia('(any-pointer: fine)').matches

export function useTouchOnly(): boolean {
  const [touch] = useState(isTouchOnly)
  return touch
}
