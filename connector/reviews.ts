// What read_profile and read_reviews do (README.md, Its tools): what the index says of the profile
// behind a listing, and what other people say of it in their reviews, one page at a time, each asked
// of the index by a profile id, or a listing's folder and id, checked for its form here first, in the
// AI's words. Both are read with the app's inside (../inside/index-profile.ts), through the
// connector's guard, its answers checked there against what was asked; here, its errors are said in
// plain words, and a review's time is given as text. The numbers are the index's opinion and the
// reviews other people's words. Nothing here writes: a person gives a handshake and writes a review
// or a report only in the Forest app. On the test network, the count of reports, and a People
// profile's connected voices and Judgment, are left out, as the screens leave them out (test-network.ts).

import type { Review } from '../inside/index-answers.ts'
import { IndexNotAnswered, IndexRefused } from '../inside/index-errors.ts'
import { profileAt, reviewsAbout, reviewsNaming } from '../inside/index-profile.ts'
import { DOWN } from './index-answers.ts'
import { type Answer, checkIds, checkProfileId } from './index-api.ts'
import { type Asks, Plain } from './messages.ts'

/** `read` run, the inside's errors said plainly: the index's own words where it refused `what`. */
async function said<T>(what: string, read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (err) {
    if (err instanceof IndexRefused) throw new Plain(`The index refused this ${what}: ${err.why}`)
    if (err instanceof IndexNotAnswered) throw new Plain(DOWN)
    throw err
  }
}

/** A review as the AI sees it: its time as text. */
const seen = (r: Review) => ({ ...r, time: new Date(r.time).toISOString() })

/** read_profile: the index's numbers for one profile, by its profile id, and whether it counts; a People profile's connected voices, reports and Judgment where the tools give connections and reports. */
export async function readProfile(a: Asks, profileId: string): Promise<Answer> {
  checkProfileId(profileId)
  const got = await said('request', () => profileAt(a.index, profileId, a.reach))
  if (!got) throw new Plain('The index knows no profile by this profile id: no folder it reads shows a verification proof that gives it.')
  const { connections, reports, judgment, ...numbers } = got
  return {
    ...numbers,
    ...(a.gives('connections') && connections !== undefined && { connections }),
    ...(a.gives('reports') && reports !== undefined && { reports }),
    ...(a.gives('connections') && judgment !== undefined && { judgment }),
  }
}

/** A page of reviews about a profile, with its count of reports where the tools give reports. */
function withReports<P extends { reports: number }>(a: Asks, page: P): P | Omit<P, 'reports'> {
  if (a.gives('reports')) return page
  const { reports: _, ...rest } = page
  return rest
}

/** read_reviews: one page of the reviews about a profile, by its profile id, or naming a listing, by its folder and id; after the cursor `after` where given. */
export async function readReviews(a: Asks, about: { profileId?: string; folder?: string; id?: string }, after?: string): Promise<Answer> {
  const { profileId, folder, id } = about
  if (profileId !== undefined && folder === undefined && id === undefined) {
    checkProfileId(profileId)
    const page = await said('page of reviews', () => reviewsAbout(a.index, profileId, after, a.reach))
    return { ...withReports(a, page), reviews: page.reviews.map(seen) }
  }
  if (profileId === undefined && folder !== undefined && id !== undefined) {
    checkIds(folder, id)
    const page = await said('page of reviews', () => reviewsNaming(a.index, { folder, id }, after, a.reach))
    return { ...page, reviews: page.reviews.map(seen) }
  }
  throw new Plain('Give either profileId, for the reviews about a profile, or folder and id, for those that name a listing.')
}
