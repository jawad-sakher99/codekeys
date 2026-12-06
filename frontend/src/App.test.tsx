import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import App from './App'

test('renders the app name', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')))
  render(<App />)
  expect(screen.getByText('CodeKeys')).toBeInTheDocument()
})
