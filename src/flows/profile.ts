// A new profile, `<market>/<role>`, as the reference app makes it (services' mcp/test/app.ts,
// `addProfile`), its folder funded first (its `fund`): one credit from the wallet into the new
// folder, since a folder's first entry costs a write; the profile entry, with its market and role,
// its host, its main key's open key (so it takes messages), both pay addresses, and a verification
// for each stamp the Profiles folder holds from the verifier's current keys, made on the device
// (the reference app makes one for every stamp it holds; one from a key the verifier no longer
// signs with counts for nothing). It writes its own folder alone, nothing in the Profiles folder: the
// seed finds it again (found.ts). Only under a label of the markets' list, which every device looks
// under; never `personal`, which trust.ts makes. With no stamp that counts,
// it makes nothing and says so: a profile with no verification counts at no index; but a test
// seed's, which has no check, is made with none (test-seed.ts). When the host
// refuses a write for its price, one more credit goes in and it is written again (paid.ts). The
// device keeps its label and address, and that it was made now, and marks it new: all that comes to
// it from now shows as new.

import { type Body, entry, nextTime } from '@foundationforest/folders'
import { mainKey, openingHalf, payAddresses } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { type Profile, addProfile, markNew } from '../device.ts'
import { fund } from '../services/credits.ts'
import { readView, writeAll } from '../services/host.ts'
import { PERSONAL, markets } from '../markets.ts'
import { counted } from '../services/verifier.ts'
import { isTestSeed } from '../test-seed.ts'
import { CHECK_FIRST, NO_MARKET, Said } from '../words.ts'
import { paid } from './paid.ts'
import { openProfiles } from './profiles.ts'

/** A verification of `stamp` (the Profiles folder's JSON text of it) for `label`, made from the seed: the fields the profile entry carries beside `circuit`. */
export type Prove = (seed: Uint8Array, stamp: string, label: string) => Promise<{ verifier: string; verifierName: string; label: string; proof: string }>

export async function makeProfile(s: Services, seed: Uint8Array, label: string, prove: Prove): Promise<Profile> {
  // A label no device looks under would be a profile no other device finds.
  if (label === PERSONAL || !markets.labels.includes(label)) throw new Said(NO_MARKET)
  const [market, role] = label.split('/') as [string, string]
  const folder = await openProfiles(seed, s.host)
  const main = await mainKey(seed, label)
  const stamps = await counted(s.verifier, folder.stamps)
  if (!stamps.length && !isTestSeed(s, folder.key.address)) throw new Said(CHECK_FIRST)
  const proofs: Body[] = []
  for (const stamp of stamps) proofs.push({ circuit: 'verification', ...(await prove(seed, stamp, label)) })
  const body: Body = {
    market,
    role,
    hosts: [s.host],
    openKey: (await openingHalf(main.secret)).openKey,
    pay: { ...(await payAddresses(seed, label)) },
    proofs,
  }
  const view = await readView(s.host, main.address)
  if (view.current.size === 0) await fund(s.host, main.address, 1, folder.key)
  await paid(s.host, main.address, folder.key, () => writeAll(s.host, [entry(main, 'profile', body, nextTime(Date.now(), view, 'profile'))]))
  const made = { label, address: main.address }
  addProfile({ ...made, made: Date.now() })
  markNew(made.address)
  return made
}

