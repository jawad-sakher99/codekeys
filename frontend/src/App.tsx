import { useState } from 'react'
import ApiStatus from './components/ApiStatus'
import ResultsScreen from './components/ResultsScreen'
import TypingScreen from './components/TypingScreen'
import type { Result } from './engine/metrics'
import { SAMPLE_LESSON } from './lesson/sample'

export default function App() {
  const [result, setResult] = useState<Result | null>(null)
  // bumping the key remounts TypingScreen with fresh state
  const [run, setRun] = useState(0)
  const redo = () => {
    setResult(null)
    setRun((n) => n + 1)
  }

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
        {result ? (
          <ResultsScreen result={result} onRedo={redo} />
        ) : (
          <TypingScreen key={run} title={SAMPLE_LESSON.title} items={SAMPLE_LESSON.items} onFinish={setResult} />
        )}
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-6 h-12 flex items-center">
          <ApiStatus />
        </div>
      </footer>
    </div>
  )
}
