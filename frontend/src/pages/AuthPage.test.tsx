import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadProgress } from '../progress'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AuthPage from './AuthPage'
import LessonPage from './LessonPage'

const ada = { id: 1, username: 'ada', email: 'ada@example.com' }
const guest = { 'git-a': { stars: 2, bestWpm: 30, bestAccuracy: 96 } }

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

test('login copies guest progress to the account, then clears it', async () => {
  localStorage.setItem('codekeys.progress.v1', JSON.stringify(guest))
  const imported = vi.fn(() => ({ 'git-a': { stars: 3, bestWpm: 40, bestAccuracy: 99 } }))
  const fetchMock = mockApi({ 'POST /auth/login': ada, 'POST /progress/import': imported })
  renderPage(<AuthPage mode="login" />, '/login')
  fill('Username or email', 'ada')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  expect(await screen.findByText('other page')).toBeInTheDocument() // navigated home
  expect(imported).toHaveBeenCalledWith(guest)
  expect(loadProgress()).toEqual({})
  const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/login'))!
  expect(new Headers(init?.headers).get('X-Requested-With')).toBe('codekeys') // CSRF header
})

test('a failed login shows the API message and keeps guest progress', async () => {
  localStorage.setItem('codekeys.progress.v1', JSON.stringify(guest))
  mockApi({
    'POST /auth/login': new Response(JSON.stringify({ detail: 'Wrong username or password' }), { status: 401 }),
  })
  renderPage(<AuthPage mode="login" />, '/login')
  fill('Username or email', 'ada')
  fill('Password', 'nope')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password')
  expect(loadProgress()).toEqual(guest)
})

test('a refused import still logs in and keeps the guest copy', async () => {
  localStorage.setItem('codekeys.progress.v1', JSON.stringify(guest))
  mockApi({
    'POST /auth/login': ada,
    'POST /progress/import': new Response(JSON.stringify({ detail: 'bad' }), { status: 422 }),
    '/progress': {},
  })
  renderPage(<AuthPage mode="login" />, '/login')
  fill('Username or email', 'ada')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByText('other page')).toBeInTheDocument()
  expect(loadProgress()).toEqual(guest)
})

test('register sends username, email and password', async () => {
  const registered = vi.fn(() => ada)
  mockApi({ 'POST /auth/register': registered, 'POST /progress/import': {} })
  renderPage(<AuthPage mode="register" />, '/register')
  fill('Username', 'ada')
  fill('Email', 'ada@example.com')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))
  expect(await screen.findByText('other page')).toBeInTheDocument()
  expect(registered).toHaveBeenCalledWith({ username: 'ada', email: 'ada@example.com', password: 'correct horse' })
})

const lesson = {
  id: 1, key: 'git-a', language: 'git', level: 1, position: 1, title: 'Short flags',
  items: [{ text: '-m', explanation: 'Message flag.' }], next_lesson_id: null, previous_lesson_key: null,
}
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))

test('a logged-in user saves the attempt on the server, not in the browser', async () => {
  const saved = vi.fn(() => ({ id: 9, stars: 3, progress: { 'git-a': { stars: 3, bestWpm: 50, bestAccuracy: 100 } } }))
  mockApi({ '/auth/me': ada, '/progress': {}, '/lessons/1': lesson, 'POST /attempts': saved })
  renderPage(<LessonPage />, '/lesson/1', '/lesson/:id')
  await screen.findByText('Short flags')
  await act(async () => {}) // let the keyboard listener attach before typing
  press('-')
  press('m')
  press('Enter')
  expect(await screen.findByText('Lesson passed')).toBeInTheDocument()
  expect(saved).toHaveBeenCalledWith(expect.objectContaining({ lesson_id: 1, accuracy: 100, missed_keys: {} }))
  expect(loadProgress()).toEqual({})
  expect(screen.queryByText(/Not saved/)).not.toBeInTheDocument()
})

test('a rejected save is shown on the results screen', async () => {
  mockApi({
    '/auth/me': ada, '/progress': {}, '/lessons/1': lesson,
    'POST /attempts': new Response(JSON.stringify({ detail: 'WPM does not match' }), { status: 422 }),
  })
  renderPage(<LessonPage />, '/lesson/1', '/lesson/:id')
  await screen.findByText('Short flags')
  await act(async () => {}) // let the keyboard listener attach before typing
  press('-')
  press('m')
  press('Enter')
  expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: WPM does not match')
})
