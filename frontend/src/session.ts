/**
 * Who is logged in, and their lesson progress, for the whole app.
 * Guests: progress lives in localStorage. Logged in: progress comes from the API, and on login or
 * register the guest progress is copied to the account (best result per lesson) and then cleared.
 */
import { createContext, useContext } from 'react'
import type { User } from './api'
import type { Result } from './engine/metrics'
import type { Progress } from './progress'

export interface Session {
  /** false until we know whether someone is logged in (avoids flashing "locked" or "Log in") */
  ready: boolean
  user: User | null
  progress: Progress
  login: (login: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Remember a finished lesson. Throws if a logged-in save fails (the guest copy cannot fail). */
  saveResult: (lesson: { id: number; key: string }, result: Result) => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession must be used inside <SessionProvider>')
  return session
}
