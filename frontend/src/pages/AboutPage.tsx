import { useState, type FormEvent } from 'react'
import { errorText, sendJson, useApi } from '../api'
import { useSession } from '../session'

const field = 'mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-text focus:border-accent'
const button = 'rounded-md bg-accent px-4 py-2 font-semibold text-bg disabled:opacity-60'
const secondary = 'rounded-md border border-border px-4 py-2 text-muted hover:text-text'

/** The owner's bio: plain text (React escapes it, so no HTML runs), line breaks kept, direction from the text. */
function Bio() {
  const { user } = useSession()
  const loaded = useApi<{ bio: string }>('/about')
  const [saved, setSaved] = useState<string | null>(null)
  const bio = saved ?? loaded.data?.bio
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await sendJson<{ bio: string }>('PUT', '/about', { bio: new FormData(e.currentTarget).get('bio') })
      setSaved(res.bio)
      setEditing(false)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (loaded.error) return <p className="mt-4 text-error">{loaded.error}</p>
  if (bio === undefined) return <p className="mt-4 text-muted">Loading…</p>
  if (editing) {
    return (
      <form onSubmit={save} className="mt-4 space-y-3">
        <label className="block text-sm">
          Bio
          <textarea name="bio" dir="auto" defaultValue={bio} maxLength={4000} rows={8} className={field} />
        </label>
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className={button}>Save</button>
          <button type="button" onClick={() => setEditing(false)} className={secondary}>Cancel</button>
        </div>
      </form>
    )
  }
  return (
    <>
      <p dir="auto" className="mt-4 whitespace-pre-line leading-relaxed">
        {bio || <span className="text-muted">No bio yet.</span>}
      </p>
      {user?.is_admin && (
        <button type="button" onClick={() => setEditing(true)} className={`mt-4 ${secondary}`}>
          Edit
        </button>
      )}
    </>
  )
}

export default function AboutPage() {
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">About</h1>
      <p className="mt-2 text-muted">Made by Jawad Sakher Bani Amer</p>
      <Bio />
    </section>
  )
}
