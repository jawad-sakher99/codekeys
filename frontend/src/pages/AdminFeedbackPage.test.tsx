import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AdminFeedbackPage from './AdminFeedbackPage'

afterEach(() => vi.unstubAllGlobals())

const ITEMS = [
  { id: 2, message: 'شكرا\nsecond line', phone: '+962 79 123 4567', username: null, is_read: false, created_at: '2026-12-08T10:00:00Z' },
  { id: 1, message: 'old one', phone: null, username: 'ada', is_read: true, created_at: '2026-12-07T10:00:00Z' },
]

test('lists feedback with guest or username, phone and direction', async () => {
  mockApi({ '/admin/feedback': ITEMS })
  renderPage(<AdminFeedbackPage />, '/admin/feedback')
  const items = await screen.findAllByRole('listitem')
  expect(within(items[0]).getByText('guest')).toBeInTheDocument()
  expect(within(items[0]).getByText('+962 79 123 4567')).toBeInTheDocument()
  expect(within(items[0]).getByText(/شكرا/)).toHaveAttribute('dir', 'auto')
  expect(within(items[1]).getByText('ada')).toBeInTheDocument()
  expect(within(items[1]).queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument()
})

test('mark as read and delete update the list and tell the badge', async () => {
  const read = vi.fn(() => undefined)
  const del = vi.fn(() => undefined)
  mockApi({ '/admin/feedback': ITEMS, 'POST /admin/feedback/2/read': read, 'DELETE /admin/feedback/1': del })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const changed = vi.fn()
  window.addEventListener('codekeys:feedback-changed', changed)
  renderPage(<AdminFeedbackPage />, '/admin/feedback')
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }))
  await screen.findAllByRole('listitem')
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument())
  fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1])
  await vi.waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
  expect(read).toHaveBeenCalled()
  expect(del).toHaveBeenCalled()
  expect(changed).toHaveBeenCalledTimes(2)
  window.removeEventListener('codekeys:feedback-changed', changed)
})

test('an item already deleted in another tab leaves the list', async () => {
  mockApi({
    '/admin/feedback': ITEMS,
    'POST /admin/feedback/2/read': () => new Response(JSON.stringify({ detail: 'No such feedback' }), { status: 404 }),
  })
  renderPage(<AdminFeedbackPage />, '/admin/feedback')
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }))
  await vi.waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a non-admin sees the API refusal', async () => {
  mockApi({ '/admin/feedback': new Response(JSON.stringify({ detail: 'Admins only' }), { status: 403 }) })
  renderPage(<AdminFeedbackPage />, '/admin/feedback')
  expect(await screen.findByRole('alert')).toHaveTextContent('Admins only')
})

test('feedback from a deleted account says "deleted user", not "guest"', async () => {
  mockApi({
    '/admin/feedback': [
      { id: 3, message: 'bye', phone: null, username: null, from_deleted_user: true, is_read: true, created_at: '2026-12-08T11:00:00Z' },
    ],
  })
  renderPage(<AdminFeedbackPage />, '/admin/feedback')
  const [item] = await screen.findAllByRole('listitem')
  expect(within(item).getByText('deleted user')).toBeInTheDocument()
  expect(within(item).queryByText('guest')).not.toBeInTheDocument()
})
