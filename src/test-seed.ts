// A test seed, for AI testing of the app and for app reviewers (Claude's, OpenAI's): a seed whose
// Profiles folder's address the config lists (config.ts, `testSeeds`). An AI can't approve a
// passkey, and a reviewer may take no extra verification step, so its 24 words open it with no
// passkey, from /type-words (screens/ImportWords.tsx), and it is in use here by an id of its own in a
// passkey's place, `test:<address>`, which no passkey's id can be (theirs are base64url). It is
// held with no 15 minutes, and kept in this browser's localStorage (device.ts), so every tab of it is
// in, the connect page an AI app opens in a new tab among them, until the person taps Leave this test
// seed in You: its words are handed to reviewers, so they are no secret. Only a seed the config lists
// is ever kept (`keepIfTest`), and only while it lists it is it held again (main.tsx). It skips
// Get verified and makes profiles with no check (flows/profile.ts). Nothing else changes: it posts,
// messages and spends credits like anyone, and since it has no check, the index ignores it, and
// messages it sends show to nobody (flows/inbox.ts). Every other seed is as it always was.

import { keepTestSeed } from './device.ts'
import { walletKey } from './flows/profiles.ts'

const PREFIX = 'test:'

/** The id a test seed is in use by here, in a passkey's place. */
export const testIdOf = (address: string) => `${PREFIX}${address}`

/** Whether the id in use is a test seed's. */
export const isTestId = (id: string | null | undefined): boolean => typeof id === 'string' && id.startsWith(PREFIX)

/** Whether the Profiles folder at `address` is a test seed's, as `s` lists them. */
export const isTestSeed = (s: { testSeeds?: string[] }, address: string): boolean => !!s.testSeeds?.includes(address)

/** The address of the Profiles folder a test seed's id names. */
export const addressOfTest = (id: string) => id.slice(PREFIX.length)

/** `seed` kept in this browser if it is a test seed `s` lists, by its own Profiles folder's address: its id; else nothing kept, and null. The one way a seed is kept on a device. */
export async function keepIfTest(s: { testSeeds?: string[] }, seed: Uint8Array): Promise<string | null> {
  const address = (await walletKey(seed)).address
  if (!isTestSeed(s, address)) return null
  const id = testIdOf(address)
  keepTestSeed(id, seed)
  return id
}
