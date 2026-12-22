import { useEffect, useState } from 'react'

// Same origin as the page (/api is proxied to the backend), so the httpOnly login cookie is first-party.
export const API_URL = import.meta.env.VITE_API_URL ?? '/api'

// Response shapes of the backend (backend/app/schemas.py)
export interface Language {
  slug: string
  name: string
  lesson_count: number
}

export interface LessonSummary {
  id: number
  key: string
  level: number
  position: number
  title: string
  item_count: number
}

export interface Item {
  text: string
  explanation: string
}

export interface Lesson {
  id: number
  key: string
  language: string
  level: number
  position: number
  title: string
  items: Item[]
  next_lesson_id: number | null
  previous_lesson_key: string | null
}

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export interface User {
  id: number
  username: string
  email: string
  /** shows admin buttons only; the API checks the role again on every admin call */
  is_admin: boolean
}

/**
 * Fired when the API says there is no valid session (401) for a page request: the account was blocked or
 * deleted, or the login expired. The session listens and logs out (detail = the API's reason).
 * The login and register forms are left out: their 401 is a wrong password, shown on the form.
 */
export const SESSION_ENDED = 'codekeys:session-ended'
const FORMS = ['/auth/login', '/auth/register']

/**
 * Set by the session while someone is logged in. Requests then say so, and the API answers 401 (not guest data)
 * if the login has expired, so the app notices at once instead of when a finished lesson cannot be saved.
 */
let member = false
export const setMember = (on: boolean) => {
  member = on
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = { ...init?.headers, ...(member && { 'X-Member': '1' }) }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!res.ok) {
    const detail = await res.json().then((b) => b.detail, () => null)
    // validation errors (422) come as a list. Only our own messages ("Value error, ...") are written for people;
    // pydantic's built-in ones (patterns, lengths) are not, so those keep the generic text.
    const msg = Array.isArray(detail) ? String(detail[0]?.msg ?? '') : ''
    const first = msg.startsWith('Value error, ') ? msg.slice('Value error, '.length) : ''
    const message = typeof detail === 'string' ? detail : first || `Request failed (${res.status})`
    if (res.status === 401 && !FORMS.includes(path)) window.dispatchEvent(new CustomEvent(SESSION_ENDED, { detail: message }))
    throw new ApiError(message, res.status)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const getJson = <T>(path: string) => request<T>(path)

/** State-changing call. The custom header is the CSRF guard: the API refuses any POST without it,
 * and another site cannot add it to a request without a CORS preflight that the API never accepts. */
export const postJson = <T>(path: string, body?: unknown) => sendJson<T>('POST', path, body)

export const sendJson = <T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
  request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'codekeys' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

/** First message of a failed call: the API's own text, or a network message. */
export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Cannot reach the API')

export async function getHealth(): Promise<boolean> {
  try {
    return (await getJson<{ status: string }>('/health')).status === 'ok'
  } catch {
    return false
  }
}

/** Fetch `path` on mount and whenever it changes (null: nothing to fetch). Never returns data of an older path. */
export function useApi<T>(path: string | null): { data?: T; error?: string } {
  const [state, setState] = useState<{ path?: string; data?: T; error?: string }>({})
  useEffect(() => {
    if (path === null) return
    let current = true
    getJson<T>(path).then(
      (data) => current && setState({ path, data }),
      (e: unknown) => current && setState({ path, error: errorText(e) }),
    )
    return () => {
      current = false
    }
  }, [path])
  return state.path === path ? state : {}
}
