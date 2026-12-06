import { fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { renderPage } from '../test/render'
import KeyboardRequired from './KeyboardRequired'
import { mockApi } from '../test/mockApi'

afterEach(() => vi.unstubAllGlobals())

/** A device whose only pointer is coarse (a finger) or which also has a fine one (mouse/trackpad). */
const device = (touchOnly: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' ? touchOnly : !touchOnly }))

test('a touch-only device sees the keyboard message instead of the typing screen, and can override it', async () => {
  device(true)
  mockApi({})
  renderPage(<KeyboardRequired><p>typing screen</p></KeyboardRequired>, '/')
  expect(await screen.findByRole('heading', { name: 'CodeKeys needs a physical keyboard' })).toBeInTheDocument()
  expect(screen.queryByText('typing screen')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'I have a keyboard' }))
  expect(screen.getByText('typing screen')).toBeInTheDocument()
})

test('a device with a mouse or trackpad goes straight to typing', async () => {
  device(false)
  mockApi({})
  renderPage(<KeyboardRequired><p>typing screen</p></KeyboardRequired>, '/')
  expect(await screen.findByText('typing screen')).toBeInTheDocument()
})
