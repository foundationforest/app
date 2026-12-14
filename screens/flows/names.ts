// What a screen calls the other member of a conversation: the name a facts proof in one of their
// messages shows, made for this reader under a key trusted here (the inside's theirName), the newest
// first; else the market and role their profile entry states, such as Tutoring student; else
// Someone. Never a folder id: it means nothing to a person.

import { type Opened, theirName, trustedOf } from '../../inside/index.ts'
import { theOffer } from './checks.ts'
import { words } from './profiles.ts'

/** The other member's folder id. */
export const otherOf = (c: Opened, me: string) => c.members.find((m) => m !== me) ?? c.members[0]!

/** A name as its facts show it: a full name alone, else the parts in their order. */
const joined = (facts: { name: string; value: string }[]) => facts.find((f) => f.name === 'full_name')?.value ?? facts.map((f) => f.value).join(' ')

/** What the other member's profile entry says they are, in words: `tutoring/student` is Tutoring student. */
function roleOf(c: Opened, other: string): string | null {
  const body = c.profiles.get(other)?.fields.body as { label?: unknown } | undefined
  if (typeof body?.label !== 'string' || body.label === '') return null
  const [market = '', role = ''] = body.label.split('/')
  return role ? `${words(market)} ${role.replaceAll('-', ' ')}` : words(market)
}

/** The name to show for the other member of `c`, read for the profile `me`. */
export async function nameIn(c: Opened, me: string): Promise<string> {
  const other = otherOf(c, me)
  let trusted: ReturnType<typeof trustedOf> = []
  try {
    trusted = trustedOf(await theOffer())
  } catch {
    // No verifier answered: no name is trusted, and the role stands.
  }
  for (const m of [...c.messages].reverse()) {
    if (m.folder !== other || !trusted.length) continue
    try {
      const n = await theirName({ folder: me }, c, m, trusted)
      if (n?.name.length) return joined(n.name)
    } catch {
      // A proof that cannot be checked shows no name.
    }
  }
  return roleOf(c, other) ?? 'Someone'
}
