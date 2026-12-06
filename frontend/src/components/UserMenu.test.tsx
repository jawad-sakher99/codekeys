import { fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import UserMenu from './UserMenu'

afterEach(() => vi.unstubAllGlobals())

test('logout calls the API and shows the guest links', async () => {
  const logout = vi.fn(() => undefined)
  mockApi({ '/auth/me': { id: 1, username: 'ada', email: 'a@example.com' }, '/progress': {}, 'POST /auth/logout': logout })
  renderPage(<UserMenu />, '/')
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
  expect(logout).toHaveBeenCalled()
})

test('a failed logout still shows the user as logged out', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? Promise.reject(new TypeError('offline'))
      : new Response(JSON.stringify(url.endsWith('/auth/me') ? { id: 1, username: 'ada', email: 'a@example.com' } : {})),
  ))
  renderPage(<UserMenu />, '/')
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
})
