// The markets' shapes as the app holds them: the shapes' own files at the commit in SHAPES (directory,
// labels, shared lists and each market file), brought by ./standard.sh as format/files.json and read
// with the format's own code (format/shapes.ts, fromFiles). They come with the app: nothing is fetched
// while it runs. What a role is asked, what fits and how it is said are the format's; the inside adds
// no words of its own.

import { type Asked, type Files, type Shapes, fromFiles } from '../format/shapes.ts'
import files from '../format/files.json' with { type: 'json' }

/** The shapes at SHAPES, read once. */
export const shapes: Shapes = fromFiles(files as unknown as Files)

/** Every market profile's label the directory names, `<market>/<role>`, in its order: markets renamed or gone are not among them. */
export function marketLabels(): string[] {
  return shapes.directory.markets.flatMap((market) => market.roles.map((r) => `${market.name}/${r.role}`))
}

/**
 * A listing's fields as a market asks them of the role `label` names, in order, for a screen to draw:
 * the format's `ask`, as it gives them, each with its rules, its words and how its answer is written.
 * Throws, in the format's words, on a label that is no market profile's.
 */
export function listingFields(label: string): Asked[] {
  return shapes.ask(label, 'listing')
}

/**
 * Why one answer does not fit `field`, a listing's field as listingFields gives it, in the format's
 * words, or null: its checkAnswer, for a form to say so as a person types. One answer: a field that
 * takes several is asked once for each. How many answers, a role's rules and whether a photo names a
 * file the listing names are the whole listing's, which writeListing checks.
 */
export function checkAnswer(field: Asked, answer: unknown): string | null {
  return shapes.checkAnswer(field, answer, 'listing')
}
