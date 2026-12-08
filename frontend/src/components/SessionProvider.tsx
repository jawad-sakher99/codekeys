import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getJson, postJson, SESSION_ENDED, type User } from '../api'
import type { Progress } from '../progress'
import { SessionContext, type Session } from '../session'

/** Provides the session (see session.ts). */
export default function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [progress, setProgress] = useState<Progress>({})
  const [notice, setNotice] = useState<string | null>(null)
  const loggedIn = useRef(false)
  useEffect(() => {
    loggedIn.current = user !== null
  }, [user])

  // any 401 means the session is gone (blocked, deleted, expired): log out here, the pages follow
  useEffect(() => {
    const ended = (e: Event) => {
      const reason = (e as CustomEvent<string>).detail
      if (reason === 'Not logged in' && !loggedIn.current) return // a guest, as expected
      setNotice(reason === 'Not logged in' ? 'Your session has ended. Please log in again.' : reason)
      setUser(null)
      setProgress({})
    }
    window.addEventListener(SESSION_ENDED, ended)
    return () => window.removeEventListener(SESSION_ENDED, ended)
  }, [])

  // the cookie is httpOnly, so JavaScript cannot see it: ask the API who we are
  useEffect(() => {
    let current = true
    getJson<User>('/auth/me')
      .then(async (me) => {
        if (!current) return
        setUser(me) // logged in even if the progress call below fails
        const serverProgress = await getJson<Progress>('/progress').catch(() => ({}))
        if (current) setProgress(serverProgress)
      })
      .catch(() => {}) // 401 = not logged in (API down too): the login page is shown
      .finally(() => current && setReady(true))
    return () => {
      current = false
    }
  }, [])

  const startSession = useCallback(async (me: User) => {
    const serverProgress = await getJson<Progress>('/progress').catch(() => ({}))
    setNotice(null)
    setUser(me)
    setProgress(serverProgress)
  }, [])

  const value = useMemo<Session>(
    () => ({
      ready,
      user,
      notice,
      progress,
      login: async (login, password) => startSession(await postJson<User>('/auth/login', { login, password })),
      register: async (username, email, password, hpField = '') =>
        startSession(await postJson<User>('/auth/register', { username, email, password, hp_field: hpField })),
      logout: async () => {
        try {
          await postJson('/auth/logout')
        } finally {
          // shown as logged out either way; if the call failed, the cookie may bring the session back on reload
          setUser(null)
          setProgress({})
        }
      },
      saveResult: async (lesson, result) => {
        const saved = await postJson<{ progress: Progress }>('/attempts', {
          lesson_id: lesson.id,
          wpm: result.wpm,
          raw_wpm: result.rawWpm,
          accuracy: result.accuracy,
          errors: result.errors,
          duration_ms: Math.max(1, Math.round(result.timeMs)),
          missed_keys: Object.fromEntries(result.missedKeys),
        })
        setProgress(saved.progress)
      },
    }),
    [ready, user, notice, progress, startSession],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
