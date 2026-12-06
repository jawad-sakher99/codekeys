import { useState } from 'react'

export interface Point {
  created_at: string
  language: string
  mode: string
  wpm: number
  accuracy: number
}

const W = 720
const H = 220
const PAD = { top: 12, right: 16, bottom: 28, left: 40 }
const date = (s: string) => new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/**
 * Accuracy over time: one series, so no legend (the heading names it). Thin 2px line, 8px markers,
 * recessive grid, a crosshair + tooltip on hover, and a table view for screen readers and exact values.
 */
export default function AccuracyChart({ points }: { points: Point[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const low = Math.max(0, Math.min(80, Math.floor((Math.min(...points.map((p) => p.accuracy)) - 5) / 10) * 10))
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW)
  const y = (acc: number) => PAD.top + ((100 - acc) / (100 - low)) * plotH
  const ticks = Array.from({ length: (100 - low) / 10 + 1 }, (_, i) => low + i * 10)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.accuracy)}`).join(' ')

  function onMove(e: React.MouseEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * plotW
    setHover(points.length === 1 ? 0 : Math.round((px / plotW) * (points.length - 1)))
  }

  const h = hover === null ? null : points[hover]
  return (
    <figure>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
          aria-label={`Accuracy of your last ${points.length === 1 ? 'result' : `${points.length} results`}, from ${points[0].accuracy}% to ${points[points.length - 1].accuracy}%`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px]">
                {t}%
              </text>
            </g>
          ))}
          <text x={PAD.left} y={H - 8} className="fill-muted text-[11px]">{date(points[0].created_at)}</text>
          <text x={W - PAD.right} y={H - 8} textAnchor="end" className="fill-muted text-[11px]">
            {date(points[points.length - 1].created_at)}
          </text>
          {h && hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} className="stroke-muted" strokeWidth={1} strokeDasharray="3 3" />
          )}
          <path d={path} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) => (
            <circle key={i} cx={x(i)} cy={y(p.accuracy)} r={hover === i ? 5 : 4} className="fill-accent stroke-surface" strokeWidth={2} />
          ))}
          {/* hit area larger than the marks */}
          <rect x={PAD.left} y={0} width={plotW} height={H} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>
        {h && hover !== null && (
          <div role="tooltip" className="pointer-events-none absolute top-0 rounded-md border border-border bg-surface-2 px-3 py-2 text-xs shadow-lg"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > points.length / 2 ? '-105%' : '5%'})` }}>
            <p className="text-muted">{date(h.created_at)} · {h.language} {h.mode}</p>
            <p className="font-mono text-text">{h.accuracy}% · {h.wpm} wpm</p>
          </div>
        )}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted hover:text-text">Show as table</summary>
        <table className="mt-2 w-full text-left font-mono text-xs">
          <thead className="text-muted">
            <tr><th className="py-1">Date</th><th>Language</th><th>Mode</th><th>WPM</th><th>Accuracy</th></tr>
          </thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={i} className="border-t border-border">
                <td className="py-1">{date(p.created_at)}</td><td>{p.language}</td><td>{p.mode}</td><td>{p.wpm}</td><td>{p.accuracy}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
