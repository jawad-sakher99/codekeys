import { screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import ProgressPage from './ProgressPage'

const ada = { id: 1, username: 'ada', email: 'ada@example.com' }
const git = { slug: 'git', name: 'Git & GitHub CLI', lesson_count: 18, lessons_passed: 3, best_wpm: 52, tests_taken: 2 }
const sql = { slug: 'sql', name: 'SQL', lesson_count: 16, lessons_passed: 0, best_wpm: null, tests_taken: 0 }

afterEach(() => vi.unstubAllGlobals())

test('shows best WPM per language, the accuracy chart and the most-missed keys', async () => {
  const history = [
    { created_at: '2026-12-01T10:00:00Z', language: 'git', mode: 'lesson', wpm: 40, accuracy: 92 },
    { created_at: '2026-12-02T10:00:00Z', language: 'git', mode: 'test', wpm: 52, accuracy: 97.5 },
  ]
  mockApi({ '/auth/me': ada, '/progress': {}, '/stats': { languages: [git, sql], history, missed_keys: [[';', 7], [' ', 2]] } })
  renderPage(<ProgressPage />, '/progress')

  const gitTile = (await screen.findByText('Git & GitHub CLI')).closest('li')!
  expect(within(gitTile).getByText('52')).toBeInTheDocument()
  expect(within(gitTile).getByText('3/18 lessons · 2 tests')).toBeInTheDocument()
  expect(within(screen.getByText('SQL').closest('li')!).getByText('–')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /Accuracy of your last 2 results, from 92% to 97.5%/ })).toBeInTheDocument()
  expect(screen.getByRole('table')).toHaveTextContent('97.5%')
  expect(screen.getByText(';')).toBeInTheDocument()
  expect(screen.getByText('␣')).toBeInTheDocument()
})

test('empty state when nothing was saved yet', async () => {
  mockApi({ '/auth/me': ada, '/progress': {}, '/stats': { languages: [sql], history: [], missed_keys: [] } })
  renderPage(<ProgressPage />, '/progress')
  expect(await screen.findByText('No results yet.')).toBeInTheDocument()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
})

test('guests see a short message with a sign-up button, and no failing request', async () => {
  const fetchMock = mockApi({})
  renderPage(<ProgressPage />, '/progress')
  expect(await screen.findByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register?next=%2Fprogress')
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/stats'))).toBe(false)
})
