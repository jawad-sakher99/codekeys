import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../session'

/**
 * Members only: guests are sent to the login page, which brings them back here afterwards (?next=).
 * The API refuses guests too (401); this only spares them pages that would fail.
 */
export default function RequireAuth() {
  const { ready, user } = useSession()
  const { pathname, search } = useLocation()
  // a user seen here and now gone = they logged out: plain /login, so the next person on this browser
  // does not land on the last user's page after logging in
  const [hadUser, setHadUser] = useState(false)
  if (user && !hadUser) setHadUser(true)
  if (!ready) return <p className="text-muted">Loading…</p>
  if (!user) return <Navigate to={hadUser ? '/login' : `/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}
