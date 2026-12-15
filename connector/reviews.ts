// What read_profile and read_reviews do (README.md, Its tools): what the index says of the profile
// behind a listing, and what other people say of it in their reviews, one page at a time, each asked
// of the index by a profile id, or a listing's folder and id, checked for its form before it goes in
// a path, and each answer checked against what was asked (index-answers.ts). The numbers are the
// index's opinion and the reviews other people's words. Nothing here writes: a person gives a
// handshake and writes a review or a report only in the Forest app.

import { type Answer, profileAt, reviewsAt } from './index-api.ts'
import type { Asks } from './messages.ts'
import { Plain } from './messages.ts'

/** The fetch an index request goes through: the call's, through the guard. */
const getOf = (a: Asks): typeof fetch => a.reach.fetch ?? fetch

/** read_profile: the index's numbers for one profile, by its profile id, and whether it counts. */
export async function readProfile(a: Asks, profileId: string): Promise<Answer> {
  const got = await profileAt(getOf(a), a.index, profileId)
  if (!got) throw new Plain('The index knows no profile by this profile id: no folder it reads shows a verification proof that gives it.')
  return got
}

/** read_reviews: one page of the reviews about a profile, by its profile id, or naming a listing, by its folder and id; after the cursor `after` where given. */
export async function readReviews(a: Asks, about: { profileId?: string; folder?: string; id?: string }, after?: string): Promise<Answer> {
  const { profileId, folder, id } = about
  if (profileId !== undefined && folder === undefined && id === undefined) return reviewsAt(getOf(a), a.index, { profileId }, after)
  if (profileId === undefined && folder !== undefined && id !== undefined) return reviewsAt(getOf(a), a.index, { folder, id }, after)
  throw new Plain('Give either profileId, for the reviews about a profile, or folder and id, for those that name a listing.')
}
