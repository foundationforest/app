// Search Forest, as the index's own pages draw it: a pill with a magnifying glass, its words, and a
// round arrow. Sending it opens the index's search in a new tab: leaving the app's own tab would drop
// the seed it holds. The app asks the index nothing here; the words go only to the index, in its
// address, as its own pages send them.

import { useState } from 'react'

import { INDEX } from './config.ts'
import { Icon } from './icons.tsx'

/** The index's page for `words`: its search, or its front with none. */
export function searchAt(words: string): string {
  const q = words.trim()
  return q ? `${INDEX}/listings?q=${encodeURIComponent(q)}` : `${INDEX}/`
}

export function Search() {
  const [words, setWords] = useState('')
  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        open(searchAt(words), '_blank', 'noopener,noreferrer')
      }}
    >
      <Icon name="magnifying-glass" size={20} bold />
      <input type="search" name="q" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search Forest" aria-label="Search Forest" autoComplete="off" maxLength={200} enterKeyHint="search" />
      <button type="submit" className="go" aria-label="Search">
        <Icon name="arrow-right" size={18} bold />
      </button>
    </form>
  )
}
