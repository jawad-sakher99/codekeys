import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getJson, postJson, SESSION_ENDED, setMember, type User } from '../api'
import { clearProgress, loadProgress, recordResult, type Progress } from '../progress'
import { SessionContext, type Session } from '../session'

/** The account's progress. What this browser kept from playing as a guest moves to the account first. */
async function accountProgress(): Promise<Progress> {
  const guest = loadProgress()
  if (Object.keys(guest).length > 0) {
    try {
      const merged = await postJson<Progress>('/progress/import', guest)
      clearProgress() // only once the server has it
      return merged
    } catch {
      // the login itself still works; the copy stays in the browser and the next visit tries again
    }
  }
  return getJson<Progress>('/progress').catch(() => ({}))
}

/** Provides the session (see session.ts). */
export default function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [progress, setProgress] = useState<Progress>(loadProgress)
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
      setMember(false)
      setUser(null)
      setProgress(loadProgress())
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
        setMember(true)
        setUser(me) // logged in even if the progress call below fails
        const serverProgress = await accountProgress()
        if (current) setProgress(serverProgress)
      })
      .catch(() => {}) // 401 = not logged in (API down too): a guest
      .finally(() => current && setReady(true))
    return () => {
      current = false
    }
  }, [])

  const startSession = useCallback(async (me: User) => {
    setMember(true)
    const serverProgress = await accountProgress()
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
          setMember(false)
          setUser(null)
          setProgress(loadProgress())
        }
      },
      saveResult: async (lesson, result) => {
        if (!user) {
          // the stored copy first: another tab may have added to it (empty when storage is blocked)
          setProgress(recordResult({ ...progress, ...loadProgress() }, lesson.key, result))
          return
        }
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
