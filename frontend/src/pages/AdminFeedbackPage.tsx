import { useEffect, useState } from 'react'
import { errorText, getJson, sendJson } from '../api'

export interface FeedbackItem {
  id: number
  message: string
  phone: string | null
  username: string | null
  is_read: boolean
  created_at: string
}

/** Tells the header badge to count unread feedback again. */
export const FEEDBACK_CHANGED = 'codekeys:feedback-changed'

const action = 'text-sm text-info underline underline-offset-2 hover:text-text disabled:opacity-60'

/** The admin's inbox. The API refuses everyone else (403), and that refusal is what a non-admin sees here. */
export default function AdminFeedbackPage() {
  const [items, setItems] = useState<FeedbackItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    getJson<FeedbackItem[]>('/admin/feedback').then(
      (data) => current && setItems(data),
      (e: unknown) => current && setError(errorText(e)),
    )
    return () => {
      current = false
    }
  }, [])

  async function change(item: FeedbackItem, method: 'POST' | 'DELETE') {
    if (method === 'DELETE' && !window.confirm('Delete this message?')) return
    setError(null)
    try {
      await sendJson(method, method === 'POST' ? `/admin/feedback/${item.id}/read` : `/admin/feedback/${item.id}`)
      setItems((list) =>
        method === 'POST'
          ? (list ?? []).map((i) => (i.id === item.id ? { ...i, is_read: true } : i))
          : (list ?? []).filter((i) => i.id !== item.id),
      )
      window.dispatchEvent(new Event(FEEDBACK_CHANGED))
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold">Feedback</h1>
      {error && <p role="alert" className="mt-4 text-error">{error}</p>}
      {items === null && !error && <p className="mt-4 text-muted">Loading…</p>}
      {items?.length === 0 && <p className="mt-4 text-muted">No feedback yet.</p>}
      <ul className="mt-6 space-y-4">
        {items?.map((item) => (
          <li key={item.id}
            className={`rounded-md border p-4 ${item.is_read ? 'border-border' : 'border-accent bg-surface'}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted">
              <span>
                {!item.is_read && <span className="mr-2 font-semibold text-accent">New</span>}
                <span className="font-mono">{item.username ?? 'guest'}</span>
                {item.phone && <span className="ml-3 font-mono">{item.phone}</span>}
              </span>
              <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
            </div>
            <p dir="auto" className="mt-3 whitespace-pre-line break-words">{item.message}</p>
            <div className="mt-3 flex gap-4">
              {!item.is_read && (
                <button type="button" onClick={() => change(item, 'POST')} className={action}>Mark as read</button>
              )}
              <button type="button" onClick={() => change(item, 'DELETE')} className={action}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
