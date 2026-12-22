import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import TestPage from './TestPage'

const test30 = { language: 'git', duration_ms: 30_000, items: ['git status', 'git log'], token: 'ticket-1' }
const ada = { id: 1, username: 'ada', email: 'ada@example.com' }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))

async function takeTest() {
  await screen.findByText(/Start typing to begin/)
  await act(async () => {}) // let the keyboard listener attach
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] })
  ;[...'git'].forEach(press)
  await act(async () => {}) // the run ticket arrives (its ready time is on the fake clock too)
  act(() => void vi.advanceTimersByTime(30_500))
  await act(async () => {}) // let the save start before the real clock comes back
  vi.useRealTimers()
}

test('a logged-in test asks for a run ticket on the first key and saves with it', async () => {
  const saved = vi.fn(() => ({ id: 1 }))
  const started = vi.fn(() => ({ token: 'run-1' }))
  mockApi({ '/auth/me': ada, '/progress': {}, '/languages': [], '/languages/git/test?seconds=30&run=0': test30,
    'POST /tests/start': started, 'POST /tests/attempts': saved })
  renderPage(<TestPage />, '/test?lang=git&s=30', '/test')
  await takeTest()
  expect(await screen.findByText('Saved')).toBeInTheDocument()
  expect(started).toHaveBeenCalledWith({ token: 'ticket-1' })
  expect(saved).toHaveBeenCalledWith(expect.objectContaining({ token: 'run-1', accuracy: 100, errors: 0 }))
  expect(screen.getByRole('button', { name: 'New test' })).toBeInTheDocument()
})

test('a rejected save is shown, and switching duration loads a new test', async () => {
  const fetchMock = mockApi({
    '/auth/me': ada, '/progress': {}, '/languages': [],
    '/languages/git/test?seconds=30&run=0': test30,
    '/languages/git/test?seconds=60&run=0': { ...test30, duration_ms: 60_000, token: 'ticket-60' },
    'POST /tests/start': { token: 'run-1' },
    'POST /tests/attempts': new Response(JSON.stringify({ detail: 'Test submitted before its time was up' }), { status: 422 }),
  })
  renderPage(<TestPage />, '/test?lang=git&s=30', '/test')
  await takeTest()
  expect(await screen.findByText('Not saved: Test submitted before its time was up')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '60s' }))
  await screen.findByText(/Start typing to begin/)
  expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('seconds=60&run=0'))).toBe(true)
})

test('the test waits for the session, so a logged-in user who types at once still gets a run ticket', async () => {
  let resolveMe!: (r: Response) => void
  const me = new Promise<Response>((r) => (resolveMe = r))
  const started = vi.fn(() => ({ token: 'run-1' }))
  mockApi({ '/auth/me': () => me, '/progress': {}, '/languages': [], '/languages/git/test?seconds=30&run=0': test30,
    'POST /tests/start': started, 'POST /tests/attempts': { id: 1 } })
  renderPage(<TestPage />, '/test?lang=git&s=30', '/test')
  expect(await screen.findByText('Loading test…')).toBeInTheDocument()
  await act(async () => {}) // the test items arrived, the session has not
  expect(screen.queryByText(/Start typing to begin/)).toBeNull()
  await act(async () => resolveMe(new Response(JSON.stringify(ada))))
  await takeTest()
  expect(await screen.findByText('Saved')).toBeInTheDocument()
  expect(started).toHaveBeenCalledOnce()
})

test('a guest takes a Git test; nothing is sent to the server', async () => {
  const fetchMock = mockApi({ '/languages': [], '/languages/git/test?seconds=30&run=0': test30 })
  renderPage(<TestPage />, '/test?lang=git&s=30', '/test')
  await takeTest()
  expect(await screen.findByRole('status')).toHaveTextContent('Not saved. Sign up to save your tests and appear on the leaderboard.')
  expect(screen.getByText('raw wpm')).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})

test('a guest who taps a locked language gets the sign-up prompt, not a test', async () => {
  const languages = [{ slug: 'git', name: 'Git', lesson_count: 1 }, { slug: 'sql', name: 'SQL', lesson_count: 1 }]
  const fetchMock = mockApi({ '/languages': languages, '/languages/git/test?seconds=60&run=0': test30 })
  renderPage(<TestPage />, '/test', '/test')
  fireEvent.click(await screen.findByRole('button', { name: 'SQL' }))
  expect(await screen.findByText(/^Sign up to save your progress and unlock/)).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/languages/sql'))).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Git' }))
  expect(await screen.findByText(/Start typing to begin/)).toBeInTheDocument()
})
