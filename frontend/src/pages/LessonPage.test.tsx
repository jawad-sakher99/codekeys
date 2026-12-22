import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import LessonPage from './LessonPage'

const lesson = (over: object) => ({
  id: 1,
  key: 'git-a',
  language: 'git',
  level: 1,
  position: 1,
  title: 'Short flags',
  items: [
    { text: '-m', explanation: 'Message flag.' },
    { text: '-a', explanation: 'All flag.' },
  ],
  next_lesson_id: 2,
  previous_lesson_key: null,
  ...over,
})

beforeEach(() => {
  mockApi({
    '/lessons/1': lesson({}),
    '/lessons/2': lesson({ id: 2, key: 'git-b', title: 'Refs', previous_lesson_key: 'git-a', next_lesson_id: null }),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const press = (key: string) => act(() => void fireEvent.keyDown(window, { key }))
const typeText = (text: string) => [...text].forEach(press)

const renderAt = (path: string) =>
  renderPage(<LessonPage />, path, '/lesson/:id')

test('type a whole lesson, see results, progress is saved, next lesson opens', async () => {
  const saved = vi.fn(() => ({ id: 9, stars: 3, progress: { 'git-a': { stars: 3, bestWpm: 50, bestAccuracy: 100 } } }))
  mockApi({
    '/auth/me': { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false }, '/progress': {}, 'POST /attempts': saved,
    '/lessons/1': lesson({}),
    '/lessons/2': lesson({ id: 2, key: 'git-b', title: 'Refs', previous_lesson_key: 'git-a', next_lesson_id: null }),
  })
  renderAt('/lesson/1')
  expect(await screen.findByText('Short flags')).toBeInTheDocument()
  await act(async () => {}) // let the keyboard listener attach before typing

  typeText('-m')
  expect(screen.getByText('Message flag.')).toBeInTheDocument()
  press('Enter')
  typeText('-a')
  press('Enter')

  expect(screen.getByText('Lesson passed')).toBeInTheDocument()
  expect(saved).toHaveBeenCalledWith(expect.objectContaining({ lesson_id: 1, accuracy: 100 }))

  fireEvent.click(screen.getByRole('button', { name: 'Next lesson' }))
  expect(await screen.findByText('Refs')).toBeInTheDocument()
  expect(screen.queryByText('Lesson passed')).not.toBeInTheDocument() // the new lesson starts on its typing screen
})

test('a locked lesson cannot be opened by URL', async () => {
  renderAt('/lesson/2')
  expect(await screen.findByText('Refs is locked')).toBeInTheDocument()
})

test('an admin opens a locked lesson by URL', async () => {
  mockApi({
    '/lessons/2': lesson({ id: 2, key: 'git-b', title: 'Refs', previous_lesson_key: 'git-a', next_lesson_id: null }),
    '/auth/me': { id: 1, username: 'boss', email: 'b@example.com', is_admin: true },
    '/progress': {},
  })
  renderAt('/lesson/2')
  expect(await screen.findByText('Refs')).toBeInTheDocument()
  expect(screen.queryByText('Refs is locked')).not.toBeInTheDocument()
})

test('unknown lesson shows the API error', async () => {
  renderAt('/lesson/99')
  expect(await screen.findByRole('alert')).toHaveTextContent('Not found. Go home')
  expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
})

test('a guest lesson is kept in this browser only, opens the next one and shows the sign-up prompt', async () => {
  const fetchMock = mockApi({ '/lessons/1': lesson({}), '/lessons/2': lesson({ id: 2, key: 'git-b', title: 'Refs', previous_lesson_key: 'git-a' }) })
  renderAt('/lesson/1')
  await screen.findByText('Short flags')
  await act(async () => {}) // let the keyboard listener attach before typing
  typeText('-m')
  press('Enter')
  typeText('-a')
  press('Enter')
  expect(screen.getByText('Lesson passed')).toBeInTheDocument()
  expect(screen.getByText('Sign up to save your progress and unlock Terminal, SQL, Python and C++')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register?next=%2Flearn%2Fgit')
  expect(JSON.parse(localStorage.getItem('codekeys.progress.v1')!)['git-a']).toMatchObject({ stars: 3, bestAccuracy: 100 })
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Next lesson' }))
  expect(await screen.findByText('Refs')).toBeInTheDocument()
  expect(screen.queryByText('Refs is locked')).not.toBeInTheDocument()
})

test('a guest who opens a lesson of a locked language by URL gets the sign-up prompt', async () => {
  mockApi({ '/lessons/50': new Response(JSON.stringify({ detail: 'Not logged in' }), { status: 401 }) })
  renderAt('/lesson/50')
  expect(await screen.findByText(/^Sign up to save your progress and unlock/)).toBeInTheDocument()
})
