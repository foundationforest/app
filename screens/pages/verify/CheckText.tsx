// A verifier's text before a check, word for word and in full, scrolled inside its card. Served as
// one string, it is one paragraph. Served with its rows split by line breaks, each line is a row:
// its label is its words up to the first full stop where more follows, the rest under it; a line
// that is one sentence has no label.

/** A line as a row: its label, where it has one, and the rest. */
export function rowOf(line: string): { label: string | null; text: string } {
  const at = line.indexOf('. ')
  if (at < 0 || !line.slice(at + 2).trim()) return { label: null, text: line }
  return { label: line.slice(0, at), text: line.slice(at + 2) }
}

export function CheckText({ text, label }: { text: string; label: string }) {
  const lines = text.split('\n').filter((l) => l.trim())
  return (
    // Focusable so a keyboard scrolls it.
    <div className={lines.length > 1 ? 'check-text rows' : 'check-text'} tabIndex={0} role="region" aria-label={label}>
      {lines.length > 1 ? (
        lines.map((line) => {
          const row = rowOf(line)
          return (
            <p key={line}>
              {row.label && <strong>{row.label}</strong>}
              {row.text}
            </p>
          )
        })
      ) : (
        <p>{text}</p>
      )}
    </div>
  )
}
