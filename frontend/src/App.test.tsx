import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import SessionProvider from './components/SessionProvider'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { mockApi } from './test/mockApi'

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MemoryRouter>,
  )

test('home lists languages with passed counts from guest progress', async () => {
  mockApi({ '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 18 }], '/health': { status: 'ok' } })
  localStorage.setItem(
    'codekeys.progress.v1',
    JSON.stringify({ 'git-a': { stars: 2, bestWpm: 30, bestAccuracy: 96 }, 'sql-a': { stars: 3, bestWpm: 1, bestAccuracy: 99 } }),
  )
  renderAt('/')
  expect(screen.getByText('CodeKeys')).toBeInTheDocument()
  expect(await screen.findByText('Git & GitHub CLI')).toBeInTheDocument()
  expect(screen.getByText('18 lessons · 1 passed')).toBeInTheDocument()
})

test('shows the API error when languages cannot load', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  renderAt('/')
  expect(await screen.findByText('Cannot reach the API')).toBeInTheDocument()
})

test('unknown pages show a not-found message', async () => {
  mockApi({})
  renderAt('/nope')
  expect(await screen.findByText(/Page not found/)).toBeInTheDocument()
})

test('About is in the main navigation for guests', async () => {
  mockApi({})
  renderAt('/nope')
  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about')
})
