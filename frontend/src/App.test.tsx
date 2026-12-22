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
  renderAt('/login')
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

test('guests have the whole main navigation, and log in / sign up', async () => {
  mockApi({})
  renderAt('/nope')
  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Test', 'Leaderboard', 'Progress', 'About'])
  expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register')
})

test('?next= brings a guest back to the page they wanted after logging in', async () => {
  mockApi({
    'POST /auth/login': ada,
    '/progress': {},
    '/languages': [],
    '/leaderboard/git?as=1': { language: 'git', entries: [], you: null },
  })
  renderAt(`/login?next=${encodeURIComponent('/leaderboard?lang=git')}`)
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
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

test('a guest who opens an admin page logs in first and keeps it in ?next=', async () => {
  mockApi({})
  renderAt('/admin/users')
  expect(await screen.findByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register?next=%2Fadmin%2Fusers')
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

const LANGUAGES = [
  { slug: 'git', name: 'Git & GitHub CLI', lesson_count: 18 },
  { slug: 'sql', name: 'SQL', lesson_count: 16 },
]
const PROMPT = 'Sign up to save your progress and unlock Terminal, SQL, Python and C++'

test('a guest sees the home page: Git open, the other languages locked with a sign-up prompt', async () => {
  const fetchMock = mockApi({ '/languages': LANGUAGES })
  renderAt('/')
  expect(await screen.findByRole('link', { name: /Git & GitHub CLI.*18 lessons · 0 passed/ })).toHaveAttribute('href', '/learn/git')
  fireEvent.click(screen.getByRole('link', { name: /SQL.*Sign up to unlock/ }))
  expect(await screen.findByText(PROMPT)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'SQL' })).toBeInTheDocument()
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register?next=%2Flearn%2Fsql')
  const paths = fetchMock.mock.calls.map(([url]) => String(url))
  expect(paths.some((p) => p.includes('/languages/sql') || p.includes('/stats'))).toBe(false) // nothing that would 401
})

test('members see no lock and no prompt, and their requests carry the member header', async () => {
  const fetchMock = mockApi({ '/auth/me': ada, '/progress': {}, '/languages': LANGUAGES })
  renderAt('/')
  expect(await screen.findByRole('link', { name: /SQL.*16 lessons · 0 passed/ })).toBeInTheDocument()
  expect(screen.queryByText(/Sign up/)).not.toBeInTheDocument()
  const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/languages'))!
  expect(new Headers(init?.headers).get('X-Member')).toBe('1')
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/import'))).toBe(false)
})
