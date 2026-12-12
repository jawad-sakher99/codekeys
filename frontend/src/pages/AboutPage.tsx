import { useState, type FormEvent } from 'react'
import { errorText, sendJson, useApi } from '../api'
import PlainText from '../components/PlainText'
import { useSession } from '../session'

const field = 'mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-text focus:border-accent'
const button = 'rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg disabled:opacity-60'
const secondary = 'rounded-md border border-border px-4 py-2 text-muted hover:text-text'

/** The owner's bio: plain text (React escapes it, so no HTML runs), line breaks kept, direction from the text.
 * Also shown on the login and register pages: one source (GET /about), so an edit here shows there too. */
export function Bio({ quiet = false }: { quiet?: boolean } = {}) {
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

  // on the login pages a failed bio is not worth an error box: nobody has done anything yet
  if (loaded.error) return quiet ? null : <p className="mt-4 text-error">{loaded.error}</p>
  if (bio === undefined) return quiet ? null : <p className="mt-4 text-muted">Loading…</p>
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
          <button type="button" onClick={() => { setEditing(false); setError(null) }} className={secondary}>
            Cancel
          </button>
        </div>
      </form>
    )
  }
  return (
    <>
      {bio ? <PlainText text={bio} className="mt-4 leading-relaxed" /> : <p className="mt-4 text-muted">No bio yet.</p>}
      {user?.is_admin && (
        <button type="button" onClick={() => setEditing(true)} className={`mt-4 ${secondary}`}>
          Edit
        </button>
      )}
    </>
  )
}

const MAX_MESSAGE = 2000

function FeedbackForm() {
  const [length, setLength] = useState(0)
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    setState('busy')
    setError(null)
    try {
      await sendJson('POST', '/feedback', {
        message: data.get('message'),
        phone: data.get('phone') || null,
        hp_field: data.get('hp_field'),
      })
      form.reset()
      setLength(0)
      setState('sent')
    } catch (err) {
      setError(errorText(err))
      setState('idle')
    }
  }

  return (
    <section aria-labelledby="feedback-title" className="mt-12 border-t border-border pt-8">
      <h2 id="feedback-title" className="text-xl font-semibold">Feedback</h2>
      <p className="mt-2 text-sm text-muted">Found a bug or have an idea? Tell me.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm">
          Message
          <textarea name="message" dir="auto" required maxLength={MAX_MESSAGE} rows={6} className={field}
            aria-describedby="message-count" onChange={(e) => {
              setLength(e.target.value.length)
              if (state === 'sent') setState('idle') // a new message is not sent yet
            }} />
        </label>
        <p id="message-count" className="-mt-3 text-right text-xs text-muted">
          {length} / {MAX_MESSAGE}
        </p>
        <label className="block text-sm">
          Phone number (optional)
          <input name="phone" type="tel" autoComplete="tel" maxLength={32}
            aria-describedby="phone-hint" className={field} />
        </label>
        <p id="phone-hint" className="-mt-3 text-xs text-muted">
          Only the site owner sees this. Add it if you want a reply.
        </p>
        {/* honeypot: hidden from people and screen readers, so only bots fill it. Its name and label match
            nothing that browsers or password managers autofill, so a real message is never dropped as spam. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Leave this empty
            <input name="hp_field" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        {state === 'sent' && <p role="status" className="text-sm text-accent">Thanks! Your message was sent.</p>}
        <button type="submit" disabled={state === 'busy'} className={button}>
          Send
        </button>
      </form>
    </section>
  )
}

export default function AboutPage() {
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">About</h1>
      <p className="mt-2 text-muted">Made by Jawad Sakher Bani Amer</p>
      <Bio />
      <FeedbackForm />
    </section>
  )
}
