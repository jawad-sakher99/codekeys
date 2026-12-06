import { vi } from 'vitest'
import { API_URL } from '../api'

/**
 * Stub fetch. `routes` maps "/path" (any method) or "POST /path" to a JSON body, or to a function
 * that gets the parsed request body. Unknown paths answer 404, so /auth/me is a guest by default.
 */
export function mockApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API_URL, '')
    const method = init?.method ?? 'GET'
    const key = `${method} ${path}` in routes ? `${method} ${path}` : path
    if (!(key in routes)) return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 })
    const route = routes[key]
    const body = await (typeof route === 'function' ? route(init?.body ? JSON.parse(String(init.body)) : undefined) : route)
    if (body instanceof Response) return body
    return body === undefined ? new Response(null, { status: 204 }) : new Response(JSON.stringify(body))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
