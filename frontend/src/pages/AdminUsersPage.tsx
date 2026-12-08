import { useState } from 'react'
import { useApi } from '../api'

interface AdminUser {
  username: string
  created_at: string
  attempts: number
  last_activity: string | null
  is_admin: boolean
}

interface AdminUsers {
  total: number
  page: number
  page_size: number
  users: AdminUser[]
}

const date = (iso: string) => new Date(iso).toLocaleDateString()
const pageButton = 'rounded-md border border-border px-3 py-1 hover:border-text disabled:opacity-60 disabled:hover:border-border'

/** Read-only list of accounts for the admin. The API refuses everyone else (403), which is what they see here. */
export default function AdminUsersPage() {
  const [page, setPage] = useState(1)
  const { data, error } = useApi<AdminUsers>(`/admin/users?page=${page}`)
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <section className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold">Users</h1>
      {error && <p role="alert" className="mt-4 text-error">{error}</p>}
      {!data && !error && <p className="mt-4 text-muted">Loading…</p>}
      {data && (
        <>
          <p className="mt-2 text-muted">
            <span className="font-mono text-text">{data.total}</span> registered {data.total === 1 ? 'user' : 'users'}
          </p>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-4 font-medium">Username</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Signed up</th>
                  <th scope="col" className="py-2 pr-4 font-medium text-right">Attempts</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Last activity</th>
                  <th scope="col" className="py-2 font-medium">Admin</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.username} className="border-b border-border">
                    <td className="py-2 pr-4 font-mono">{u.username}</td>
                    <td className="py-2 pr-4"><time dateTime={u.created_at}>{date(u.created_at)}</time></td>
                    <td className="py-2 pr-4 text-right font-mono">{u.attempts}</td>
                    <td className="py-2 pr-4">
                      {u.last_activity ? <time dateTime={u.last_activity}>{date(u.last_activity)}</time> : <span className="text-muted">never</span>}
                    </td>
                    <td className="py-2">{u.is_admin ? 'yes' : 'no'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
              <button type="button" className={pageButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span className="text-muted">Page {page} of {pages}</span>
              <button type="button" className={pageButton} disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
