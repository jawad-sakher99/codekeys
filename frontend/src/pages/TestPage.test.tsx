import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import TestPage from './TestPage'

const test30 = { language: 'git', duration_ms: 30_000, items: ['git status', 'git log'], token: 'ticket-1' }
const ada = { id: 1, username: 'ada', email: 'ada@example.com' }

beforeEach(() => localStorage.clear())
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
  act(() => void vi.advanceTimersByTime(30_500))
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

test('a guest sees the result and an invitation to sign up', async () => {
  const fetchMock = mockApi({ '/languages': [], '/languages/git/test?seconds=30&run=0': test30 })
  renderPage(<TestPage />, '/test?lang=git&s=30', '/test')
  await takeTest()
  expect(await screen.findByRole('link', { name: 'Sign up' })).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([url]) => /tests\/(start|attempts)/.test(String(url)))).toBe(false)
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
