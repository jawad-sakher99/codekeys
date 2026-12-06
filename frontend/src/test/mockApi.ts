import { vi } from 'vitest'
import { API_URL } from '../api'

/** Stub fetch: answers each API path with its JSON body, anything else with 404. */
export function mockApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => {
    const path = url.replace(API_URL, '')
    return path in routes
      ? new Response(JSON.stringify(routes[path]))
      : new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
