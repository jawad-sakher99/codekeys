import { useState } from 'react'
import { errorText, sendJson, useApi } from '../api'

interface AdminUser {
  id: number
  username: string
  created_at: string
  attempts: number
  last_activity: string | null
  is_admin: boolean
  is_blocked: boolean
}

interface AdminUsers {
  total: number
  page: number
  page_size: number
  users: AdminUser[]
}

type Change = 'blocked' | 'unblocked' | 'deleted'

const date = (iso: string) => new Date(iso).toLocaleDateString()
const pageButton = 'rounded-md border border-border px-3 py-1 hover:border-text disabled:opacity-60 disabled:hover:border-border'
const action = 'text-info underline underline-offset-2 hover:text-text disabled:opacity-60'

const CONFIRM: Record<'block' | 'unblock' | 'delete', (name: string) => string> = {
  block: (name) =>
    `Block ${name}?\n\nThey are logged out on their next click, cannot log in until you unblock them, ` +
    'and leave the leaderboard. Their username stays taken.',
  unblock: (name) => `Unblock ${name}? They can log in again.`,
  delete: (name) =>
    `Permanently delete ${name}?\n\nTheir account and all their lesson and test results are erased. ` +
    'This cannot be undone. Their feedback messages stay, shown as "deleted user".',
}

/** Accounts for the admin, with block and delete. The API refuses everyone else (403), which is what they see here. */
export default function AdminUsersPage() {
  const [page, setPage] = useState(1)
  const { data, error } = useApi<AdminUsers>(`/admin/users?page=${page}`)
  // actions done on this page, applied over the loaded list (no refetch needed)
  const [changes, setChanges] = useState<Record<number, Change>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const deleted = Object.values(changes).filter((c) => c === 'deleted').length
  const users = (data?.users ?? [])
    .filter((u) => changes[u.id] !== 'deleted')
    .map((u) => (changes[u.id] ? { ...u, is_blocked: changes[u.id] === 'blocked' } : u))
  const total = (data?.total ?? 0) - deleted
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  async function act(user: AdminUser, kind: 'block' | 'unblock' | 'delete') {
    if (!window.confirm(CONFIRM[kind](user.username))) return
    setBusy(user.id)
    setActionError(null)
    try {
      if (kind === 'delete') await sendJson('DELETE', `/admin/users/${user.id}`)
      else await sendJson('POST', `/admin/users/${user.id}/${kind}`)
      setChanges((c) => ({ ...c, [user.id]: kind === 'delete' ? 'deleted' : kind === 'block' ? 'blocked' : 'unblocked' }))
    } catch (e) {
      setActionError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold">Users</h1>
      {error && <p role="alert" className="mt-4 text-error">{error}</p>}
      {!data && !error && <p className="mt-4 text-muted">Loading…</p>}
      {data && (
        <>
          <p className="mt-2 text-muted">
            <span className="font-mono text-text">{total}</span> registered {total === 1 ? 'user' : 'users'}
          </p>
          {actionError && <p role="alert" className="mt-4 text-error">{actionError}</p>}
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-4 font-medium">Username</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Signed up</th>
                  <th scope="col" className="py-2 pr-4 font-medium text-right">Attempts</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Last activity</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Admin</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                  <th scope="col" className="py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-border">
                    <td className="py-2 pr-4 font-mono">{u.username}</td>
                    <td className="py-2 pr-4"><time dateTime={u.created_at}>{date(u.created_at)}</time></td>
                    <td className="py-2 pr-4 text-right font-mono">{u.attempts}</td>
                    <td className="py-2 pr-4">
                      {u.last_activity ? <time dateTime={u.last_activity}>{date(u.last_activity)}</time> : <span className="text-muted">never</span>}
                    </td>
                    <td className="py-2 pr-4">{u.is_admin ? 'yes' : 'no'}</td>
                    <td className="py-2 pr-4">
                      {u.is_blocked ? (
                        <span className="rounded-full border border-error px-2 py-0.5 text-xs font-semibold text-error">Blocked</span>
                      ) : (
                        <span className="text-muted">active</span>
                      )}
                    </td>
                    <td className="py-2 whitespace-nowrap">
                      {/* admins (you included) cannot be blocked or deleted; the API refuses it too */}
                      {!u.is_admin && (
                        <span className="flex gap-4">
                          <button type="button" className={action} disabled={busy === u.id}
                            aria-label={`${u.is_blocked ? 'Unblock' : 'Block'} ${u.username}`}
                            onClick={() => act(u, u.is_blocked ? 'unblock' : 'block')}>
                            {u.is_blocked ? 'Unblock' : 'Block'}
                          </button>
                          <button type="button" className={`${action} text-error`} disabled={busy === u.id}
                            aria-label={`Delete ${u.username}`} onClick={() => act(u, 'delete')}>
                            Delete
                          </button>
                        </span>
                      )}
                    </td>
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
