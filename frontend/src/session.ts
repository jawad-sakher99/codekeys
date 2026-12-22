/**
 * Who is logged in, and their lesson progress, for the whole app.
 * Accounts: progress comes from the API. Guests: it lives in localStorage, and moves to the account (best per
 * lesson) when they log in or register. Guests get one language, the API refuses them the others.
 */
import { createContext, useContext } from 'react'
import type { User } from './api'
import type { Result } from './engine/metrics'
import type { Progress } from './progress'

export interface Session {
  /** false until we know whether someone is logged in (avoids flashing "locked" or "Log in") */
  ready: boolean
  user: User | null
  /** why the last session ended (e.g. "This account is blocked"), shown on the login page; null after a login */
  notice: string | null
  progress: Progress
  login: (login: string, password: string) => Promise<void>
  /** hpField: the hidden honeypot input, empty for people */
  register: (username: string, email: string, password: string, hpField?: string) => Promise<void>
  logout: () => Promise<void>
  /** Save a finished lesson: on the server (throws if that fails), or in this browser for a guest. */
  saveResult: (lesson: { id: number; key: string }, result: Result) => Promise<void>
}

export const FREE_LANGUAGE = 'git' // same as the backend (app/guest.py)
export const isLanguageLocked = (user: User | null, slug: string) => user === null && slug !== FREE_LANGUAGE

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession must be used inside <SessionProvider>')
  return session
}
