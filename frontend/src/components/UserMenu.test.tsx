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

test('the admin sees the unread count', async () => {
  mockApi({
    '/auth/me': { id: 1, username: 'boss', email: 'b@example.com', is_admin: true },
    '/progress': {},
    '/admin/feedback/unread-count': { count: 3 },
  })
  renderPage(<UserMenu />, '/')
  expect(await screen.findByRole('link', { name: 'Feedback, 3 unread' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users')
})

test('a normal user has no feedback link', async () => {
  const fetchMock = mockApi({ '/auth/me': { id: 1, username: 'ada', email: 'a@example.com', is_admin: false }, '/progress': {} })
  renderPage(<UserMenu />, '/')
  await screen.findByRole('button', { name: 'Log out' })
  expect(screen.queryByRole('link', { name: /Feedback/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/admin/'))).toBe(false)
})
