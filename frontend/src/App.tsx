import { Link, NavLink, Route, Routes } from 'react-router'
import ApiStatus from './components/ApiStatus'
import RequireAuth from './components/RequireAuth'
import ThemeToggle from './components/ThemeToggle'
import UserMenu from './components/UserMenu'
import AboutPage from './pages/AboutPage'
import AdminFeedbackPage from './pages/AdminFeedbackPage'
import AdminUsersPage from './pages/AdminUsersPage'
import AuthPage from './pages/AuthPage'
import LeaderboardPage from './pages/LeaderboardPage'
import ProgressPage from './pages/ProgressPage'
import TestPage from './pages/TestPage'
import HomePage from './pages/HomePage'
import LessonListPage from './pages/LessonListPage'
import LessonPage from './pages/LessonPage'
import { useSession } from './session'

const NAV: [string, string][] = [
  ['/test', 'Test'],
  ['/leaderboard', 'Leaderboard'],
  ['/progress', 'Progress'],
  ['/about', 'About'],
]

export default function App() {
  const { user } = useSession()
  // guests can only reach About (and log in): the rest would send them to the login page
  const nav = user ? NAV : NAV.filter(([to]) => to === '/about')
  return (
    <div className="min-h-screen flex flex-col">
      {/* first Tab stop: jump past the header straight to the page */}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 rounded-md bg-surface-2 px-3 py-2 text-sm text-text">
        Skip to content
      </a>
      <header className="border-b border-border">
        {/* phones: logo + account on the first row, the nav on its own row below */}
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 sm:py-0 sm:h-14 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <Link to="/" className="inline-flex min-h-11 items-center font-mono font-semibold whitespace-nowrap">
            <span className="text-accent">&gt;_</span> CodeKeys
          </Link>
          <nav aria-label="Main" className="order-last sm:order-none w-full sm:w-auto flex items-center gap-5 text-sm">
            {nav.map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) => `inline-flex min-h-11 items-center border-b-2 ${isActive ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text'}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <UserMenu />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="focus-visible:outline-none flex-1 mx-auto max-w-5xl w-full px-4 sm:px-6 py-8 sm:py-12">
        <Routes>
          {/* members only; public: About, login, register (and the not-found page) */}
          <Route element={<RequireAuth />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/learn/:slug" element={<LessonListPage />} />
            <Route path="/lesson/:id" element={<LessonPage />} />
            <Route path="/test" element={<TestPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>
          <Route path="/about" element={<AboutPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route
            path="*"
            element={
              <h1 className="text-muted">
                Page not found. <Link to="/" className="text-info underline underline-offset-2 hover:text-text">Go home</Link>
              </h1>
            }
          />
        </Routes>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-12 flex items-center">
          <ApiStatus />
        </div>
      </footer>
    </div>
  )
}
