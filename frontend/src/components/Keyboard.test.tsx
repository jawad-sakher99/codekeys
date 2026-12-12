import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { keyFor } from '../lib/keyboard'
import Keyboard from './Keyboard'
import EditorWindow from './EditorWindow'
import { createEngine, typeKey } from '../engine/engine'

const press = (id: string) => fireEvent.pointerDown(document.querySelector(`[data-key="${id}"]`)!)
const lit = () => [...document.querySelectorAll('[data-next]')].map((k) => k.getAttribute('data-key'))

beforeEach(() => localStorage.clear())

test('keyFor: symbols need Shift plus their base key', () => {
  expect(keyFor('<')).toEqual({ key: ',', shift: true })
  expect(keyFor('=')).toEqual({ key: '=', shift: false })
  expect(keyFor('+')).toEqual({ key: '=', shift: true })
  expect(keyFor('A')).toEqual({ key: 'a', shift: true })
  expect(keyFor('"')).toEqual({ key: "'", shift: true })
  expect(keyFor('\\')).toEqual({ key: '\\', shift: false })
  expect(keyFor('|')).toEqual({ key: '\\', shift: true })
  expect(keyFor('\n')).toEqual({ key: 'Enter', shift: false })
  expect(keyFor('é')).toBeNull()
})

test('the next key lights up, and Shift when the character needs it', () => {
  const { rerender } = render(<Keyboard next="g" fix={false} />)
  expect(lit()).toEqual(['g'])
  rerender(<Keyboard next="<" fix={false} />)
  expect(lit().toSorted()).toEqual([',', 'ShiftLeft', 'ShiftRight'])
  rerender(<Keyboard next="a" fix />) // a typo is waiting: Backspace is next
  expect(lit()).toEqual(['Backspace'])
})

test('a pressed key shows feedback', () => {
  render(<Keyboard next="a" fix={false} />)
  fireEvent.keyDown(window, { key: 'q' })
  expect(document.querySelector('[data-key="q"]')).toHaveAttribute('data-pressed', 'true')
  fireEvent.keyUp(window, { key: 'q' })
  expect(document.querySelector('[data-key="q"]')).not.toHaveAttribute('data-pressed')
})

test('the editor shows the file tab, and the keyboard can be hidden (saved per browser)', () => {
  const state = typeKey(createEngine('a<b'), 'a')
  const { unmount } = render(<EditorWindow language="cpp" state={state} status={null} />)
  expect(screen.getByText('main.cpp')).toBeInTheDocument()
  expect(lit().toSorted()).toEqual([',', 'ShiftLeft', 'ShiftRight'])
  fireEvent.click(screen.getByRole('button', { name: /Hide keyboard/ }))
  expect(screen.queryByTestId('keyboard')).not.toBeInTheDocument()
  unmount()
  render(<EditorWindow language="cpp" state={state} status={null} />)
  expect(screen.queryByTestId('keyboard')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Show keyboard/ })).toHaveAttribute('aria-pressed', 'false')
})

test('on desktop a click on the drawn keyboard types like a physical key (Shift is one-shot)', () => {
  const keys: string[] = []
  const listen = (e: KeyboardEvent) => keys.push(e.key)
  window.addEventListener('keydown', listen)
  render(<Keyboard next="a" fix={false} />)
  press('g')
  press('ShiftLeft')
  press(',')
  press(',')
  press('Enter')
  window.removeEventListener('keydown', listen)
  expect(keys).toEqual(['g', '<', ',', 'Enter'])
})
