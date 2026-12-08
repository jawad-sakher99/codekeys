/**
 * User-written text, shown as text (React escapes it: no HTML ever runs) with its line breaks.
 * Each line gets its own dir="auto", so in mixed text Arabic lines read right to left and English lines left to right.
 */
export default function PlainText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {text.split('\n').map((line, i) => (
        // empty lines keep their height, like a blank line in the original text
        <p key={i} dir="auto" className="min-h-[1lh] whitespace-pre-wrap break-words">
          {line}
        </p>
      ))}
    </div>
  )
}
