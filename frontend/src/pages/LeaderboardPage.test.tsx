import { screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { mockApi } from '../test/mockApi'
import { renderPage } from '../test/render'
import LeaderboardPage from './LeaderboardPage'

const row = (rank: number, username: string, wpm: number) => ({
  rank, username, wpm, accuracy: 96, created_at: '2026-12-01T10:00:00Z',
})
const ada = { id: 7, username: 'ada', email: 'ada@example.com' }

afterEach(() => vi.unstubAllGlobals())

test('shows the top rows and your own rank below them', async () => {
  mockApi({
    '/auth/me': ada, '/progress': {}, '/languages': [],
    '/leaderboard/git?as=7': { language: 'git', entries: [row(1, 'bob', 90), row(2, 'cyd', 80)], you: row(25, 'ada', 40) },
  })
  renderPage(<LeaderboardPage />, '/leaderboard', '/leaderboard')
  const rows = await screen.findAllByRole('row')
  expect(rows.map((r) => r.textContent)).toContain('25adayou4096.0%' + new Date('2026-12-01T10:00:00Z').toLocaleDateString())
  expect(within(rows[1]).getByText('bob')).toBeInTheDocument()
})

test('an empty board invites a test, with no sign-up prompt', async () => {
  mockApi({
    '/auth/me': { id: 1, username: 'ada', email: 'ada@example.com', is_admin: false }, '/progress': {}, '/languages': [],
    '/leaderboard/sql?as=1': { language: 'sql', entries: [], you: null },
  })
  renderPage(<LeaderboardPage />, '/leaderboard?lang=sql', '/leaderboard')
  expect(await screen.findByText('No ranked tests yet.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Take a 60s test' })).toHaveAttribute('href', '/test?lang=sql&s=60')
  expect(screen.queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument()
})

test('guests read the board and are invited to sign up instead of taking a test', async () => {
  mockApi({ '/languages': [], '/leaderboard/sql?as=guest': { language: 'sql', entries: [row(1, 'bob', 90)], you: null } })
  renderPage(<LeaderboardPage />, '/leaderboard?lang=sql', '/leaderboard')
  expect(await screen.findByText('bob')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register?next=%2Ftest%3Flang%3Dsql%26s%3D60')
  expect(screen.queryByRole('link', { name: 'Take a 60s test' })).not.toBeInTheDocument()
})
