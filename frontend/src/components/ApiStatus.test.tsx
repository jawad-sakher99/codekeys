import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import ApiStatus from './ApiStatus'

afterEach(() => vi.unstubAllGlobals())

test('shows online when /health answers ok', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }))))
  render(<ApiStatus />)
  expect(await screen.findByText('API online')).toBeInTheDocument()
})

test('shows offline when the request fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  render(<ApiStatus />)
  expect(await screen.findByText('API offline')).toBeInTheDocument()
})
