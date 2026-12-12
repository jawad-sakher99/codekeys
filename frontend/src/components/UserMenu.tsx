import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getJson } from '../api'
import { FEEDBACK_CHANGED } from '../pages/AdminFeedbackPage'
import { useSession } from '../session'

/** Admin only: link to the inbox with the unread count, refreshed after inbox actions and when the tab regains focus. */
function FeedbackLink() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let current = true
    let latest = 0
    const load = () => {
      // only the newest request may set the count: answers can arrive out of order
      const id = ++latest
      getJson<{ count: number }>('/admin/feedback/unread-count').then(
        (r) => current && id === latest && setCount(r.count),
        () => {},
      )
    }
    load()
    window.addEventListener(FEEDBACK_CHANGED, load)
    window.addEventListener('focus', load)
    return () => {
      current = false
      window.removeEventListener(FEEDBACK_CHANGED, load)
      window.removeEventListener('focus', load)
    }
  }, [])
  return (
    <Link to="/admin/feedback" className="inline-flex min-h-11 items-center text-muted hover:text-text"
      aria-label={count > 0 ? `Feedback, ${count} unread` : undefined}>
      Feedback{' '}
      {count > 0 && (
        <span className="rounded-full bg-accent px-1.5 py-0.5 text-xs font-semibold text-accent-fg">{count}</span>
      )}
    </Link>
  )
}

export default function UserMenu() {
  const { ready, user, logout } = useSession()
  if (!ready) return null
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-4 text-sm whitespace-nowrap">
        <Link to="/login" className="inline-flex min-h-11 items-center text-muted hover:text-text">
          Log in
        </Link>
        <Link to="/register" className="inline-flex min-h-11 items-center rounded-md border border-accent px-3 text-accent hover:bg-accent hover:text-accent-fg">
          Sign up
        </Link>
      </nav>
    )
  }
  return (
    <div className="flex items-center gap-4 text-sm whitespace-nowrap">
      {user.is_admin && (
        <>
          <FeedbackLink />
          <Link to="/admin/users" className="inline-flex min-h-11 items-center text-muted hover:text-text">
            Users
          </Link>
        </>
      )}
      <span className="font-mono text-muted">{user.username}</span>
      <button type="button" onClick={() => logout().catch(() => {})} className="inline-flex min-h-11 items-center text-muted hover:text-text">
        Log out
      </button>
    </div>
  )
}
