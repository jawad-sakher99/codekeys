import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import LessonListPage from './LessonListPage'

const lessons = [
  { id: 1, key: 'git-a', level: 1, position: 1, title: 'Short flags', item_count: 10 },
  { id: 2, key: 'git-b', level: 1, position: 2, title: 'Refs', item_count: 9 },
  { id: 3, key: 'git-c', level: 1, position: 3, title: 'Long options', item_count: 11 },
  { id: 4, key: 'git-d', level: 2, position: 4, title: 'First commands', item_count: 10 },
]

beforeEach(() => {
  mockApi({
    '/languages/git/lessons': lessons,
    '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 4 }],
  })
})
afterEach(() => vi.unstubAllGlobals())

const renderList = () =>
  renderPage(<LessonListPage />, '/learn/git', '/learn/:slug')

test('only the first lesson is open for a new user', async () => {
  renderList()
  expect(await screen.findByRole('link', { name: 'Start Short flags' })).toHaveAttribute('href', '/lesson/1')
  expect(screen.getByLabelText('Refs is locked')).toBeInTheDocument()
  expect(screen.getByLabelText('Long options is locked')).toBeInTheDocument()
  expect(screen.getByText('0 of 4 lessons passed')).toBeInTheDocument()
})

test('passing a lesson opens the next one; a failed run does not', async () => {
  mockApi({
    '/languages/git/lessons': lessons,
    '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 4 }],
    '/auth/me': { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false },
    '/progress': {
      'git-a': { stars: 3, bestWpm: 40, bestAccuracy: 99 },
      'git-b': { stars: 0, bestWpm: 40, bestAccuracy: 80 },
    },
  })
  renderList()
  const first = (await screen.findByText('Short flags')).closest('li')!
  expect(within(first).getByLabelText('3 of 3 stars')).toBeInTheDocument()
  expect(within(first).getByRole('link', { name: 'Redo Short flags' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Start Refs' })).toBeInTheDocument()
  expect(screen.getByLabelText('Long options is locked')).toBeInTheDocument()
  expect(screen.getByText('1 of 4 lessons passed')).toBeInTheDocument()
})

test('level tabs switch the visible lessons', async () => {
  renderList()
  await screen.findByText('Short flags')
  expect(screen.queryByText('First commands')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Commands/ }))
  expect(screen.getByText('First commands')).toBeInTheDocument()
  expect(screen.queryByText('Short flags')).not.toBeInTheDocument()
})

test('a guest who opens an unknown language is told so, not asked to unlock it', async () => {
  renderPage(<LessonListPage />, '/learn/cobol', '/learn/:slug')
  expect(await screen.findByRole('alert')).toHaveTextContent('Language not found. Go home')
  expect(screen.queryByText(/^Sign up/)).not.toBeInTheDocument()
})

test('unknown language shows the API error', async () => {
  mockApi({ '/auth/me': { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false }, '/progress': {}, '/languages': [] })
  renderPage(<LessonListPage />, '/learn/cobol', '/learn/:slug')
  expect(await screen.findByRole('alert')).toHaveTextContent('Not found. Go home')
  expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
})

test('an admin sees every lesson open', async () => {
  mockApi({
    '/languages/git/lessons': lessons,
    '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 4 }],
    '/auth/me': { id: 1, username: 'boss', email: 'b@example.com', is_admin: true },
    '/progress': {},
  })
  renderList()
  expect(await screen.findByRole('link', { name: 'Start Long options' })).toHaveAttribute('href', '/lesson/3')
  expect(screen.getByRole('link', { name: 'Start Refs' })).toBeInTheDocument()
  expect(screen.queryByText(/Locked/)).not.toBeInTheDocument()
})

test('the stats panel shows the best 60s test and the streak', async () => {
  mockApi({
    '/languages/git/lessons': lessons,
    '/languages': [{ slug: 'git', name: 'Git & GitHub CLI', lesson_count: 4 }],
    '/auth/me': { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false },
    '/progress': {},
    [`/stats?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`]: {
      languages: [{ slug: 'git', best_test_wpm: 61 }],
      missed_keys: [],
      streak_days: 3,
    },
  })
  renderList()
  expect(await screen.findByText('61 wpm')).toBeInTheDocument()
  expect(screen.getByText('3 days')).toBeInTheDocument()
})
