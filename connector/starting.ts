// start_conversation: a first message from a shared profile to the profile behind a listing the index
// lists, naming that listing (README.md, Connecting an AI app). The listing is read from the index,
// and the other profile's hosts from the index's answer for its folder; then the conversation is
// started as the app starts one (inside/conversations.ts, startConversation), with the access key the
// person handed this connection, paid with pieces bought from the profile's own balance, as
// send_message pays (paying.ts): one for each knock and one at least for the conversation's balance,
// three where both profiles are at one host. Never to a profile the person shared with this
// connection, and never from a listing that is not listed.

import { NotStarted } from '../inside/folders.ts'
import { TakesNoKnocks, Unfinished, startConversation } from '../inside/conversations.ts'
import { hostsAt, listingAt } from './index-api.ts'
import { type Asks, Plain, namesOf, sharedOf, speakerOf } from './messages.ts'
import { paying } from './paying.ts'

/** start_conversation: `text` to the profile behind the listing `id` of `folder`, from the shared profile `label`: the conversation's short name. */
export async function startFromListing(a: Asks, label: string, folder: string, id: string, text: string): Promise<{ started: true; profile: string; conversation: string }> {
  const s = sharedOf(a.shared, label)
  if (a.shared.some((o) => o.folder === folder)) throw new Plain('This listing is in a profile the person shared with this connection: a conversation is with someone else. Nothing was sent.')
  const get = a.reach.fetch ?? fetch
  const listing = await listingAt(get, a.index, folder, id)
  if (!listing) throw new Plain('The index holds no listing with this folder and id. Nothing was sent.')
  if (listing.listed !== true) throw new Plain(`The index does not list this listing${typeof listing.why === 'string' ? ` (${listing.why})` : ''}: a conversation starts from a listed one. Nothing was sent.`)
  const hosts = await hostsAt(get, a.index, folder)
  if (!hosts) throw new Plain('The index does not know where the profile behind this listing is now. Nothing was sent.')
  const me = await speakerOf(s)
  const { conversation } = await paying(
    a.row,
    me,
    me.hosts,
    (pieces) =>
      startConversation(me, { folder, hosts }, { text, listing: { folder, id } }, pieces, a.reach).catch((err: unknown) => {
        if (err instanceof Unfinished) throw new Plain('The conversation may have been started: a host did not answer as it should. Starting it again may send the first message twice.')
        if (err instanceof TakesNoKnocks) throw new Plain('The profile behind this listing takes no new conversations now. Nothing was sent.')
        if (err instanceof NotStarted) throw new Plain('This profile, or the one behind the listing, has no started folder now. Nothing was sent.')
        throw err
      }),
    a.reach,
  )
  return { started: true, profile: s.label, conversation: namesOf([conversation.knock]).get(conversation.knock)! }
}
