import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import AuthPage from './AuthPage'
import LessonPage from './LessonPage'

const ada = { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false }

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

test('login sends the CSRF header and loads the progress from the server', async () => {
  const fetchMock = mockApi({ 'POST /auth/login': ada, '/progress': {} })
  renderPage(<AuthPage mode="login" />, '/login')
  fill('Username or email', 'ada')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  expect(await screen.findByText('other page')).toBeInTheDocument() // navigated home
  const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/login'))!
  expect(new Headers(init?.headers).get('X-Requested-With')).toBe('codekeys') // CSRF header
  expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/progress'))).toBe(true)
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/progress/import'))).toBe(false)
})

test('a failed login shows the API message', async () => {
  mockApi({
    'POST /auth/login': new Response(JSON.stringify({ detail: 'Wrong username or password' }), { status: 401 }),
  })
  renderPage(<AuthPage mode="login" />, '/login')
  fill('Username or email', 'ada')
  fill('Password', 'nope')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password')
})

test('register sends the form with the empty honeypot field', async () => {
  const registered = vi.fn(() => ada)
  mockApi({ 'POST /auth/register': registered, '/progress': {} })
  renderPage(<AuthPage mode="register" />, '/register')
  fill('Username', 'ada')
  fill('Email', 'ada@example.com')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))
  expect(await screen.findByText('other page')).toBeInTheDocument()
  expect(registered).toHaveBeenCalledWith({
    username: 'ada', email: 'ada@example.com', password: 'correct horse', hp_field: '',
  })
})

test('the honeypot is hidden from people and screen readers', () => {
  mockApi({})
  const { container } = renderPage(<AuthPage mode="register" />, '/register')
  const trap = container.querySelector('input[name="hp_field"]')!
  expect(trap).toHaveAttribute('tabindex', '-1')
  expect(trap.closest('[aria-hidden="true"]')).not.toBeNull()
})

test.each(['login', 'register'] as const)('the %s page explains CodeKeys and shows the bio from GET /about', async (mode) => {
  mockApi({ '/about': { bio: 'Student in Jordan.\nأحب البرمجة' } })
  renderPage(<AuthPage mode={mode} />, `/${mode}`)
  expect(screen.getByText('A typing trainer for programmers.')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /dark theme.*git commit/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'About and feedback' })).toHaveAttribute('href', '/about')
  expect(screen.getByRole('link', { name: 'Source code on GitHub' })).toHaveAttribute(
    'href', 'https://github.com/jawad-sakher99/codekeys',
  )
  expect(screen.getByText('Made by Jawad Sakher Bani Amer')).toBeInTheDocument()
  const line = await screen.findByText('أحب البرمجة')
  expect(line).toHaveAttribute('dir', 'auto') // one dir="auto" per line, like /about
  expect(screen.getByText('Student in Jordan.')).toHaveAttribute('dir', 'auto')
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
})

const lesson = {
  id: 1, key: 'git-a', language: 'git', level: 1, position: 1, title: 'Short flags',
  items: [{ text: '-m', explanation: 'Message flag.' }], next_lesson_id: null, previous_lesson_key: null,
}
const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))

test('a finished lesson is saved on the server', async () => {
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

const STORE = 'codekeys.progress.v1'
const guestProgress = { 'git-a': { stars: 2, bestWpm: 40, bestAccuracy: 96 } }

const signUp = async () => {
  renderPage(<AuthPage mode="register" />, '/register')
  fill('Username', 'ada')
  fill('Email', 'ada@example.com')
  fill('Password', 'correct horse')
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))
  expect(await screen.findByText('other page')).toBeInTheDocument()
}

test('signing up moves the guest progress to the account, then clears it here', async () => {
  localStorage.setItem(STORE, JSON.stringify(guestProgress))
  const imported = vi.fn(() => guestProgress)
  mockApi({ 'POST /auth/register': ada, 'POST /progress/import': imported })
  await signUp()
  expect(imported).toHaveBeenCalledWith(guestProgress)
  expect(localStorage.getItem(STORE)).toBeNull()
})

test('a refused import does not break the sign-up and keeps the copy', async () => {
  localStorage.setItem(STORE, JSON.stringify(guestProgress))
  mockApi({ 'POST /auth/register': ada, '/progress': {}, 'POST /progress/import': new Response('{}', { status: 503 }) })
  await signUp()
  expect(JSON.parse(localStorage.getItem(STORE)!)).toEqual(guestProgress)
})
