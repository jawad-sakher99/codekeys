export default function Stars({ count, className = 'text-3xl' }: { count: number; className?: string }) {
  return (
    <span className={`tracking-widest ${className}`} role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <span key={n} aria-hidden="true" className={n <= count ? 'text-warn' : 'text-border'}>
          ★
        </span>
      ))}
    </span>
  )
}
