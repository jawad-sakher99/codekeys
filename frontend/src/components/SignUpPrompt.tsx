import { Link } from 'react-router'

/** Shown to guests after a lesson and in place of a locked language. `next`: where to go once signed up. */
export default function SignUpPrompt({ next }: { next: string }) {
  const query = `?next=${encodeURIComponent(next)}`
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border bg-surface px-5 py-4">
      <p className="min-w-56 flex-1">Sign up to save your progress and unlock Terminal, SQL, Python and C++</p>
      <p className="flex items-center gap-4">
        <Link to={`/register${query}`} className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 font-semibold text-accent-fg hover:brightness-110">
          Sign up
        </Link>
        <Link to={`/login${query}`} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-text">
          Log in
        </Link>
      </p>
    </div>
  )
}
