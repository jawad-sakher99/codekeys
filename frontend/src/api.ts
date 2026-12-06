import { useEffect, useState } from 'react'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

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

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`)
  if (!res.ok) {
    const detail = await res.json().then((b) => b.detail, () => null)
    throw new ApiError(typeof detail === 'string' ? detail : `Request failed (${res.status})`, res.status)
  }
  return res.json()
}

export async function getHealth(): Promise<boolean> {
  try {
    return (await getJson<{ status: string }>('/health')).status === 'ok'
  } catch {
    return false
  }
}

/** Fetch `path` on mount and whenever it changes. Never returns data that belongs to an older path. */
export function useApi<T>(path: string): { data?: T; error?: string } {
  const [state, setState] = useState<{ path?: string; data?: T; error?: string }>({})
  useEffect(() => {
    let current = true
    getJson<T>(path).then(
      (data) => current && setState({ path, data }),
      (e: Error) => current && setState({ path, error: e instanceof ApiError ? e.message : 'Cannot reach the API' }),
    )
    return () => {
      current = false
    }
  }, [path])
  return state.path === path ? state : {}
}
