import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AdminUsersPage from './AdminUsersPage'

afterEach(() => vi.unstubAllGlobals())

const user = (username: string, over = {}) => ({
  username,
  created_at: '2026-12-01T10:00:00Z',
  attempts: 0,
  last_activity: null,
  is_admin: false,
  ...over,
})

test('shows the total and one row per user, read-only', async () => {
  mockApi({
    '/admin/users?page=1': {
      total: 2,
      page: 1,
      page_size: 50,
      users: [user('boss', { is_admin: true }), user('ada', { attempts: 7, last_activity: '2026-12-07T09:00:00Z' })],
    },
  })
  renderPage(<AdminUsersPage />, '/admin/users')
  expect(await screen.findByText(/registered users/)).toHaveTextContent('2 registered users')
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['boss', 'ada'])
  expect(within(rows[0]).getByText('never')).toBeInTheDocument()
  expect(within(rows[0]).getByText('yes')).toBeInTheDocument()
  expect(within(rows[1]).getByText('7')).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument() // one page: no paging, and nothing to edit or delete
})

test('pages through more than 50 users', async () => {
  mockApi({
    '/admin/users?page=1': { total: 51, page: 1, page_size: 50, users: [user('first')] },
    '/admin/users?page=2': { total: 51, page: 2, page_size: 50, users: [user('last')] },
  })
  renderPage(<AdminUsersPage />, '/admin/users')
  expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('last')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
})

test('a non-admin sees the refusal', async () => {
  mockApi({ '/admin/users?page=1': new Response(JSON.stringify({ detail: 'Admins only' }), { status: 403 }) })
  renderPage(<AdminUsersPage />, '/admin/users')
  expect(await screen.findByRole('alert')).toHaveTextContent('Admins only')
})
