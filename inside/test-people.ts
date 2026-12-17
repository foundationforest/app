// The test network's made-up people (test/cast/) hold a face signature from a test verifier, not
// ours, under the name the index gives its key. Until the real launch the app counts that key as a
// check wherever it trusts our verifier's keys, the screens' list (trustedOf, proofs.ts) and the
// connector's (members.ts): so a test person's page says who checked them, a review of one names
// their profile id as a review of anyone does, and the connector shows their messages. It goes at the
// real launch, with the test people: delete this file and the two lines that use it.

import type { CheckKind } from './members.ts'
import type { Trusted } from './proofs.ts'

/** The test people's verifier key, by the name the index gives it, and the kind of check it signs: a face check, with no facts that are a name. Goes at the real launch. */
export const TEST_PEOPLE: Trusted & { kind: CheckKind } = {
  key: 'a6a7b8ae4cf08b5fcc080bca411a8a641d8794268ca1e29cd67efb4360e6442d',
  name: 'Forest test people, not real',
  nameFacts: [],
  kind: 'face',
}
