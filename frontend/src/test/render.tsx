import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import SessionProvider from '../components/SessionProvider'

/** Render `element` at `path` (matched by `pattern`) inside the router and the session, like the app does. */
export function renderPage(element: ReactElement, path: string, pattern = path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <Routes>
          <Route path={pattern} element={element} />
          <Route path="*" element={<p>other page</p>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  )
}
