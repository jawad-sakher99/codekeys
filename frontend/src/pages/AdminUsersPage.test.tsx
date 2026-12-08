import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AdminUsersPage from './AdminUsersPage'

afterEach(() => vi.unstubAllGlobals())

const user = (id: number, username: string, over = {}) => ({
  id,
  username,
  created_at: '2026-12-01T10:00:00Z',
  attempts: 0,
  last_activity: null,
  is_admin: false,
  is_blocked: false,
  ...over,
})

const list = (users: ReturnType<typeof user>[], total = users.length) => ({ total, page: 1, page_size: 50, users })
const rowOf = (name: string) => screen.getByText(name).closest('tr')!

test('shows the total and one row per user; admins get no actions', async () => {
  mockApi({
    '/admin/users?page=1': list([
      user(1, 'boss', { is_admin: true }),
      user(2, 'ada', { attempts: 7, last_activity: '2026-12-07T09:00:00Z' }),
      user(3, 'spammer', { is_blocked: true }),
    ]),
  })
  renderPage(<AdminUsersPage />, '/admin/users')
  expect(await screen.findByText(/registered users/)).toHaveTextContent('3 registered users')
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['boss', 'ada', 'spammer'])
  expect(within(rowOf('boss')).queryByRole('button')).not.toBeInTheDocument()
  expect(within(rowOf('ada')).getByText('7')).toBeInTheDocument()
  expect(within(rowOf('ada')).getByRole('button', { name: 'Block ada' })).toBeInTheDocument()
  expect(within(rowOf('spammer')).getByText('Blocked')).toBeInTheDocument()
  expect(within(rowOf('spammer')).getByRole('button', { name: 'Unblock spammer' })).toBeInTheDocument()
})

test('block asks first, then calls the API and shows the badge', async () => {
  const blocked = vi.fn(() => undefined)
  mockApi({ '/admin/users?page=1': list([user(2, 'ada')]), 'POST /admin/users/2/block': blocked })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  renderPage(<AdminUsersPage />, '/admin/users')

  fireEvent.click(await screen.findByRole('button', { name: 'Block ada' }))
  expect(blocked).not.toHaveBeenCalled() // cancelled
  fireEvent.click(screen.getByRole('button', { name: 'Block ada' }))
  expect(await screen.findByText('Blocked')).toBeInTheDocument()
  expect(blocked).toHaveBeenCalled()
  expect(confirm.mock.calls[0][0]).toMatch(/Block ada\?/)
  expect(screen.getByRole('button', { name: 'Unblock ada' })).toBeInTheDocument()
})

test('delete warns that it cannot be undone, then removes the row', async () => {
  const deleted = vi.fn(() => undefined)
  mockApi({ '/admin/users?page=1': list([user(2, 'ada'), user(3, 'bob')]), 'DELETE /admin/users/2': deleted })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderPage(<AdminUsersPage />, '/admin/users')

  fireEvent.click(await screen.findByRole('button', { name: 'Delete ada' }))
  await waitFor(() => expect(screen.getByText(/registered user/)).toHaveTextContent('1 registered user'))
  expect(screen.queryByText('ada')).not.toBeInTheDocument()
  expect(deleted).toHaveBeenCalled()
  expect(confirm.mock.calls[0][0]).toMatch(/Permanently delete ada\?/)
  expect(confirm.mock.calls[0][0]).toMatch(/cannot be undone/)
})

test('a refused action shows the API message and changes nothing', async () => {
  mockApi({
    '/admin/users?page=1': list([user(2, 'ada')]),
    'POST /admin/users/2/block': new Response(JSON.stringify({ detail: 'Admins cannot be blocked or deleted' }), { status: 403 }),
  })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderPage(<AdminUsersPage />, '/admin/users')
  fireEvent.click(await screen.findByRole('button', { name: 'Block ada' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Admins cannot be blocked or deleted')
  expect(screen.queryByText('Blocked')).not.toBeInTheDocument()
})

test('pages through more than 50 users', async () => {
  mockApi({
    '/admin/users?page=1': { total: 51, page: 1, page_size: 50, users: [user(1, 'first')] },
    '/admin/users?page=2': { total: 51, page: 2, page_size: 50, users: [user(2, 'last')] },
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
