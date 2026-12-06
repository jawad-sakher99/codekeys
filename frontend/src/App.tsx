import { Link, Route, Routes } from 'react-router'
import ApiStatus from './components/ApiStatus'
import UserMenu from './components/UserMenu'
import AuthPage from './pages/AuthPage'
import HomePage from './pages/HomePage'
import LessonListPage from './pages/LessonListPage'
import LessonPage from './pages/LessonPage'

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-5xl px-6 h-14 flex items-center justify-between">
          <Link to="/" className="font-mono font-semibold">
            <span className="text-accent">&gt;_</span> CodeKeys
          </Link>
          <UserMenu />
        </div>
      </header>
      <main className="flex-1 mx-auto max-w-5xl w-full px-6 py-12">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/learn/:slug" element={<LessonListPage />} />
          <Route path="/lesson/:id" element={<LessonPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route
            path="*"
            element={
              <p className="text-muted">
                Page not found. <Link to="/" className="text-info hover:underline">Go home</Link>
              </p>
            }
          />
        </Routes>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-6 h-12 flex items-center">
          <ApiStatus />
        </div>
      </footer>
    </div>
  )
}
