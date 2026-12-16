// The other person as the boards draw them: one of seven animals on the light disc of their market,
// the market's mark in its corner. The animal is picked from their folder id, or a review's writer
// by their profile id, so one person is always the same animal. It says nothing about them.

import { paintOf } from '../../colours.ts'
import { named } from '../../flows/profiles.ts'
import { Icon } from '../../icons.tsx'

const ANIMALS = ['cat', 'dog', 'bird', 'fish', 'butterfly', 'rabbit', 'horse'] as const

/** The animal for an id: the same id, the same animal. */
export function animalOf(id: string): (typeof ANIMALS)[number] {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return ANIMALS[h % ANIMALS.length]!
}

/** The sizes the boards draw it at: the disc (look/talk.css), its animal and its corner's mark. */
const SIZES = { small: { animal: 21, mark: 9 }, card: { animal: 23, mark: 10 }, row: { animal: 27, mark: 11 }, big: { animal: 36, mark: 15 } } as const

/** The disc: `id`'s animal, in the market of `label` where known, with that market's mark in the corner. */
export function Avatar({ id, label, size = 'row' }: { id: string; label: string | null; size?: keyof typeof SIZES }) {
  const paint = label ? paintOf(label).split(' ')[0] : 'plain'
  const s = SIZES[size]
  return (
    <span className={`avatar ${size} ${paint}`} aria-hidden="true">
      <Icon name={animalOf(id)} size={s.animal} />
      {label && (
        <span className="corner">
          <Icon name={named(label).icon} size={s.mark} fill />
        </span>
      )}
    </span>
  )
}
