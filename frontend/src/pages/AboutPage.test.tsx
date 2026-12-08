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
  const bio = await screen.findByText(/مرحبا/)
  expect(bio).toHaveAttribute('dir', 'auto')
  expect(bio.textContent).toContain('<img src=x onerror=alert(1)>') // shown as text, not parsed as HTML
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
