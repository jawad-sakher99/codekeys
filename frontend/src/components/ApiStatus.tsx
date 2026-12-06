import { useEffect, useState } from 'react'
import { getHealth } from '../api'

/** Small dot in the footer that shows whether the backend answers /health. */
export default function ApiStatus() {
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    getHealth().then(setOnline)
  }, [])

  const label = online === null ? 'checking API…' : online ? 'API online' : 'API offline'
  const color = online === null ? 'bg-pending' : online ? 'bg-accent' : 'bg-error'
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted" role="status">
      <span className={`size-2 rounded-full ${color}`} aria-hidden="true" />
      {label}
    </span>
  )
}
