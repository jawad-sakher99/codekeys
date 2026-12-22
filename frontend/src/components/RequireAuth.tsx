import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../session'

/**
 * Waits until we know who is here, then shows the page. Without `guests`, a guest is sent to the login page,
 * which brings them back here afterwards (?next=). The API checks everything again; this only spares guests
 * pages that would fail.
 */
export default function RequireAuth({ guests = false }: { guests?: boolean }) {
  const { ready, user } = useSession()
  const { pathname, search } = useLocation()
  // a user seen here and now gone = they logged out (or were logged out): plain /login, so the next person on
  // this browser does not land on the last user's page after logging in
  const [hadUser, setHadUser] = useState(false)
  if (user && !hadUser) setHadUser(true)
  if (!ready) return <p className="text-muted">Loading…</p>
  if (!user && hadUser) return <Navigate to="/login" replace />
  if (!user && !guests) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}
