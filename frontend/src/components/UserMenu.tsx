import { Link } from 'react-router'
import { useSession } from '../session'

export default function UserMenu() {
  const { ready, user, logout } = useSession()
  if (!ready) return null
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-4 text-sm whitespace-nowrap">
        <Link to="/login" className="text-muted hover:text-text">
          Log in
        </Link>
        <Link to="/register" className="rounded-md border border-accent px-3 py-1 text-accent hover:bg-accent hover:text-bg">
          Sign up
        </Link>
      </nav>
    )
  }
  return (
    <div className="flex items-center gap-4 text-sm whitespace-nowrap">
      <span className="font-mono text-muted">{user.username}</span>
      <button type="button" onClick={() => logout().catch(() => {})} className="text-muted hover:text-text">
        Log out
      </button>
    </div>
  )
}
