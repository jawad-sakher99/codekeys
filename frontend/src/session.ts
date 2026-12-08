/**
 * Who is logged in, and their lesson progress (from the API), for the whole app.
 * Every page except login, register and About needs a login (see RequireAuth).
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
  /** Save a finished lesson on the server. Throws if the save fails. */
  saveResult: (lesson: { id: number; key: string }, result: Result) => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession must be used inside <SessionProvider>')
  return session
}
