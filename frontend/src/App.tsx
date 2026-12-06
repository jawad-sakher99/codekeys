import ApiStatus from './components/ApiStatus'

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-5xl px-6 h-14 flex items-center">
          <span className="font-mono font-semibold">
            <span className="text-accent">&gt;_</span> CodeKeys
          </span>
        </div>
      </header>
      <main className="flex-1 mx-auto max-w-5xl w-full px-6 py-16">
        <h1 className="text-3xl font-semibold">Type real code. Learn what it does.</h1>
        <p className="mt-3 text-muted">Git & GitHub CLI, terminal, SQL and Python.</p>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-6 h-12 flex items-center">
          <ApiStatus />
        </div>
      </footer>
    </div>
  )
}
