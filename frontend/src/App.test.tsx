import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import SessionProvider from './components/SessionProvider'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'
import { mockApi } from './test/mockApi'

afterEach(() => vi.unstubAllGlobals())

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MemoryRouter>,
  )

const ada = { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false }

test('home lists languages with passed counts from the account progress', async () => {
  mockApi({
    '/auth/me': ada,
    '/progress': { 'git-a': { stars: 2, bestWpm: 30, bestAccuracy: 96 }, 'sql-a': { stars: 3, bestWpm: 1, bestAccuracy: 99 } },
    '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 18 }],
    '/health': { status: 'ok' },
  })
  renderAt('/')
  expect(screen.getByText('CodeKeys')).toBeInTheDocument()
  expect(await screen.findByText('Git & GitHub CLI')).toBeInTheDocument()
  expect(screen.getByText('18 lessons · 1 passed')).toBeInTheDocument()
})

test('the login page shows no error box before the form is submitted, even if the API is down', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  renderAt('/')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  await act(async () => {})
  expect(screen.queryByText('Cannot reach the API')).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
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

test('a guest is sent to the login page, and comes back to the page they wanted after logging in', async () => {
  mockApi({
    'POST /auth/login': ada,
    '/progress': {},
    '/languages': [],
    '/leaderboard/git?as=1': { language: 'git', entries: [], you: null },
  })
  renderAt('/leaderboard?lang=git')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['About']) // guests: About only
  fireEvent.change(screen.getByLabelText('Username or email'), { target: { value: 'ada' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument()
})

test.each(['//evil.example', 'https://evil.example', '/' + String.fromCharCode(92) + 'evil.example'])(
  'after login, next=%s is ignored and the user lands on home',
  async (next) => {
    mockApi({ 'POST /auth/login': ada, '/progress': {}, '/languages': [], '/health': { status: 'ok' } })
    renderAt(`/login?next=${encodeURIComponent(next)}`)
    fireEvent.change(await screen.findByLabelText('Username or email'), { target: { value: 'ada' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Type real code/ })).toBeInTheDocument()
  },
)

test('About stays public', async () => {
  mockApi({ '/about': { bio: 'hi' } })
  renderAt('/about')
  expect(await screen.findByRole('heading', { name: 'About' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Feedback' })).toBeInTheDocument()
})

test('logging out sends the user to a plain login page (no ?next= for the next person)', async () => {
  mockApi({ '/auth/me': ada, '/progress': {}, '/stats': { languages: [], history: [], missed_keys: [] }, 'POST /auth/logout': undefined })
  renderAt('/progress')
  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
})

test('a guest who opens a page directly keeps it in ?next=', async () => {
  mockApi({})
  renderAt('/progress')
  expect(await screen.findByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register?next=%2Fprogress')
})

test('a user blocked while logged in is logged out on the next request and told why', async () => {
  mockApi({
    '/auth/me': ada,
    '/progress': {},
    '/health': { status: 'ok' },
    '/languages': new Response(JSON.stringify({ detail: 'This account is blocked' }), { status: 401 }),
  })
  renderAt('/')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  expect(screen.getByText('This account is blocked')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
})

test('a blocked account cannot log in and sees the reason', async () => {
  mockApi({ 'POST /auth/login': new Response(JSON.stringify({ detail: 'This account is blocked' }), { status: 403 }) })
  renderAt('/login')
  fireEvent.change(await screen.findByLabelText('Username or email'), { target: { value: 'ada' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This account is blocked')
})
