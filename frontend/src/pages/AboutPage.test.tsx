import { fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AboutPage from './AboutPage'

afterEach(() => vi.unstubAllGlobals())

const ADMIN = { id: 1, username: 'boss', email: 'b@example.com', is_admin: true }

test('shows the bio as plain text with line breaks and automatic direction', async () => {
  mockApi({ '/about': { bio: 'مرحبا\n<img src=x onerror=alert(1)>' } })
  renderPage(<AboutPage />, '/about')
  expect(screen.getByText('Made by Jawad Sakher Bani Amer')).toBeInTheDocument()
  expect(await screen.findByText('مرحبا')).toHaveAttribute('dir', 'auto')
  // second line: its own direction, and shown as text, not parsed as HTML
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toHaveAttribute('dir', 'auto')
  expect(document.querySelector('img')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
})

test('a normal user sees no Edit button', async () => {
  mockApi({ '/about': { bio: 'hi' }, '/auth/me': { ...ADMIN, is_admin: false }, '/progress': {} })
  renderPage(<AboutPage />, '/about')
  await screen.findByText('hi')
  await screen.findByText('Made by Jawad Sakher Bani Amer')
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
})

test('the admin edits the bio', async () => {
  const put = vi.fn((body: { bio: string }) => body)
  mockApi({ '/about': { bio: 'old' }, 'PUT /about': put, '/auth/me': ADMIN, '/progress': {} })
  renderPage(<AboutPage />, '/about')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'new bio' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('new bio')).toBeInTheDocument()
  expect(put).toHaveBeenCalledWith({ bio: 'new bio' })
})

test('a guest sends feedback, including the hidden honeypot field', async () => {
  const post = vi.fn(() => undefined)
  mockApi({ '/about': { bio: '' }, 'POST /feedback': post })
  renderPage(<AboutPage />, '/about')
  expect(screen.getByText('Only the site owner sees this. Add it if you want a reply.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'nice app' } })
  expect(screen.getByText('8 / 2000')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Phone number (optional)'), { target: { value: '+962 79 123 4567' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Thanks!')
  expect(post).toHaveBeenCalledWith({ message: 'nice app', phone: '+962 79 123 4567', hp_field: '' })
  expect(screen.getByLabelText('Message')).toHaveValue('')
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'a second one' } })
  expect(screen.queryByRole('status')).not.toBeInTheDocument() // the new message is not sent yet
})

test("pydantic's own validation text is not shown to people", async () => {
  mockApi({
    '/about': { bio: '' },
    'POST /feedback': () =>
      new Response(JSON.stringify({ detail: [{ msg: 'String should have at most 2000 characters' }] }), { status: 422 }),
  })
  renderPage(<AboutPage />, '/about')
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'hi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Request failed (422)')
})

test('shows the server validation message', async () => {
  mockApi({
    '/about': { bio: '' },
    'POST /feedback': () =>
      new Response(JSON.stringify({ detail: [{ msg: 'Value error, Enter a phone number with 7 to 15 digits' }] }), { status: 422 }),
  })
  renderPage(<AboutPage />, '/about')
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'hi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/^Enter a phone number with 7 to 15 digits$/)
})
