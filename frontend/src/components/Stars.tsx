import Icon from './Icon'

export default function Stars({ count, className = 'size-7' }: { count: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Icon key={n} name="star" size={0} filled={n <= count} className={`${className} ${n <= count ? 'text-warn' : 'text-border'}`} />
      ))}
    </span>
  )
}
