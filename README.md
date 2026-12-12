# The Forest app

The Forest app and its connector, being rebuilt as one product on one inside. The connector is the
MCP server through which an AI app acts in a person's profiles, with an access key the person handed
it. The inside is a TypeScript library that runs in a browser and in Node, on the standards'
[keys](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/keys/README.md),
[hosts](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/hosts/README.md)
and [conversations](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/conversations/README.md)
packages, unchanged, at the commit in `STANDARD`. For now app.forest.foundation shows one line,
"Forest is being rebuilt for launch.", and a test page at `/test` (The test page).

So far it builds getting in, the hold, the keys of a profile, the folders, the backup and
conversations. Later parts add checks, credits, the connector and the screens.

## Getting in

- **A passkey's secret:** its PRF output for the salt `forest-seed-v1`, 32 bytes, never stored. The
  salt never changes. The password manager gives it only after the device's unlock. Only `unlock`
  turns a secret into the person's seed: a main passkey's secret is the seed, a backup's opens the
  folder that holds it (The backup).
- **Passkeys belong to the page's own host.** On `app.forest.foundation` that gives the passkeys
  people already have, and the relying party is named "Forest". Anywhere else a passkey is made for
  that host and the relying party is named "Forest test", so it is never taken for the real one. Only
  a backup's user name adds "backup" and the day.
- **One person, one passkey.** Nothing makes a passkey on its own:
  - `find` only finds. A device that knows its passkeys asks for those, in the browser's own window.
    A device that knows none looks quietly, where the browser can, at the passkeys its password
    managers hold. Finding none, it says so and stops.
  - Then the person chooses: `ask`, whose sheet also reaches a passkey on another device through
    its QR code, or `make`.
  - `make` excludes every passkey the device knows, so a manager that keeps one refuses, and the
    person is told to pick another password manager or device. A manager that gives no secret, or
    one that is not 32 bytes, has its new passkey dropped.
- **Two kinds of passkey, said in its user handle,** which every sign-in gives back: 17 bytes, the
  kind's byte (1 for a main passkey, 2 for a backup), then 16 random bytes. The handle says it so a
  device that never saw the passkey knows its kind before it uses the secret.
  - Only where a manager gives no handle at all is the kind the device kept beside the passkey's id
    used. A handle in no known form is refused, even for an id the device knows. With no kind, the
    passkey is refused, never guessed: a backup's secret taken for a seed would open an empty Forest
    of its own.
  - A 16-byte handle is the form made before the rebuild, which says no kind. It is refused with its
    own error, which names the passkey and tells the person to remove it at their password manager,
    then make a new one. It is not dropped: removing it is the person's choice.
- **Refused at once:** an app's own browser (Instagram's, TikTok's and the like), which reaches no
  password manager, and a browser that says it has no PRF. One that says nothing is let try: a
  passkey that gives no secret is refused then, and one just made is dropped.
- **The 24 words:** the seed's 32 bytes in BIP39's English words, the standard's `exportWords` and
  `importWords`.

## The hold

After an unlock the seed stays in the page's memory for 15 minutes since the last action, or until
the page closes. Then the passkey is asked again. The minutes are the clock's: a device asleep counts
them too, though no timer fires while it sleeps. Actions that start together share one unlock.

## The keys of a profile

The seed and a label, such as `tutoring/tutor`, give the profile's keys by the standards' recipe,
always the same: its profile id, its main key (whose public key is the folder id), its knock keys
and its folder keys. The empty label is the Profiles folder: only the person's own keys open it.

What the inside adds is which access keys a profile entry lists, each with all four rights unless
told otherwise:

| Key | Family | What it is for |
|---|---|---|
| The app's key | `app` | The person's own devices |
| The spare | `handed` | The next key to hand to an AI app, listed before anyone holds it. None on the Profiles folder |
| Handed-out keys | `handed` | One for each AI app |

- **Why a spare:** a host's public feed shows the order entries arrive. Adding a key to several
  profiles at the moment an AI app connects would show those profiles belong to one person. With a
  spare already listed, handing it out writes nothing.
- **Ids are not random.** Each is the first 16 bytes of HKDF-SHA512 of the main key's secret with
  `forest-app/key/<family>/<start>/<count>`: the family, the start of this life of the folder, and
  the count in that family and life, from 1.
  - So the family tells the app's keys from handed ones by the id alone. Which handed key is still
    the spare is a record, built later.
  - A folder started again has a new start, so no id comes twice.

## The folders

A profile's folder lives at its hosts, 1 to 8, each holding all of it. The inside starts, reads,
writes, closes and starts it again with the standards' own functions, unchanged: `profileEntry`,
`giveNotes`, `listKey`, `listKnock`, `endKey`, `checkUpdate`, `mergeProfiles`, `readAll`,
`viewFolder` and `write`. Hosts are passed in; the inside names none.

- **Start:** the folder's first profile entry. It names the hosts, and the label and the knock key
  (neither on the Profiles folder), folder key 1, the app's key and, but on the Profiles folder, a
  spare with all four rights. Its start is its own time, which makes its keys' ids. A host that
  holds a profile entry for the folder, a delete among them, or does not answer, stops it: starting
  afresh would bring back folder key 1 and knock key 1, which its earlier keys hold, so a folder
  that exists is only started again.
- **Read:** each host on its own (`readAll`), the hosts given, then every host any copy names, until
  none is new. Each copy is checked by `viewFolder` at the device's clock. A copy the device cannot
  use counts as that host not answering, with why, so a folder never looks unstarted, or a backup
  removed, because of what one host served: a profile entry dated more than ten minutes ahead of
  the device's clock, one that does not check, or rows the device refused and no profile entry. The
  clock stays in the read: without it, one profile entry dated far ahead would win every merge and
  block every later write.
- **Write, replace, delete:** entries signed with the app's key, plain or locked with the present
  folder key, in one request to every host the folder names. Each is dated later than the entry it
  replaces, so a slow clock never makes a write lose, and no earlier than the start, before which
  nothing counts. No host taking them is an error, `NotTaken`. A write goes on when a host the
  folder names does not answer, and gives back the hosts it could not read (Limits).
- **End a handed key:** one profile entry that ends it and lists the next spare, so a spare is
  always listed and connecting an AI app still writes nothing. The standard's `endKey` moves the
  folder key and the knock key on if the ended key held them, and gives every live key its note
  again. Only keys handed out end this way; the app's own key ends when the folder closes.
- **Close:** one profile entry that ends every key, stops knocks (the knock key listed without its
  key), drops the label, so a closed folder no longer says what it was, and moves the start. Its
  time, and the new start, are the later of now and 1 ms past the newest profile entry; it reads no
  other entry. Each key ends 1 ms before the start, so no entry counts any more, whatever its date:
  one dated before the start does not count, and one dated at or after it was signed by a key
  already ended.
- **Start again:** only a closed folder: a start later than the one before, new keys (the start
  makes new ids), the label back, and the folder key and the knock key one count on, so no key of an
  earlier life opens what the new one locks or reads its knocks.

## Writing rules

- **Build on the newest profile entry.** Before any profile entry is written, every host the folder
  names or named is read (The folders, Read). A copy that a newer one goes forward from (the
  standard's `checkUpdate`) is already in it, and left out. One copy left is taken as it is; only
  copies made apart are merged, by `mergeProfiles` in order, which keeps the newer one's hosts, and
  nothing in between is signed. The new entry is dated later than every copy. So a device that was
  offline never writes one built from its older copy: it cannot undo a change of hosts another app
  made, or bring back a key another device ended.
- **Every host the newest copy names must answer,** since one that did not could hold a newer copy.
  With no copy read at all, every host asked must answer.
- **A profile entry goes to every host it names.** No host taking it means nothing changed:
  `NotTaken`.
- **Two devices at once.** Another device may write between this one's read and its send: a host
  that answers `older` or `backward` holds what it wrote. The step then reads again, merges what the
  hosts hold, and applies itself again if it still applies, or sends the merge if it holds the
  step's change already, up to three rounds. A step ends in one of two ways: every host that
  answered holds the same profile entry, or `HostsDiffer` says what each holds. Never success while
  they differ: a host that refuses for another reason while others took it differs too.
- **One step at a time, one folder per request, no delays.** On a device, each step that writes
  reads what it builds on and writes before the next begins, so it never builds on what the device
  itself is changing. A request carries one folder's entries: two folders in one would tell the
  host they are one person's. The standard's `write` sends it as it is, halving a request a host
  finds too big and sending once more to one that answers busy; no second retry is added.

## The backup

A backup is a second passkey, of kind backup, kept in another password manager or on another
device, that opens the person's Forest when their main passkey is lost. Its seed opens only the
backup's folder: the Profiles folder of that seed, which holds the person's seed in one locked
entry.

- **Adding**, in this order:
  1. The caller makes the passkey, of kind backup, in the person's tap, before anything is read, so
     the browser still counts the tap. It is named "Forest backup 2026-12-11" for the day it is made
     ("Forest test backup 2026-12-11" off app.forest.foundation), every passkey the device knows
     excluded. A passkey that is not a backup is refused, and never dropped.
  2. Read the person's Profiles folder: every host it names must answer before anything is written.
     The backup's folder goes to those hosts.
  3. Write the record, `backup/<id>`, in the Profiles folder.
  4. Start the backup's folder: its first profile entry and its `seed` entry, in one request. It has
     no label, takes no knocks and lists one access key, with `write` alone.

  It is done when at least one host took both, and none refused them. The record comes first, so no
  backup exists without the record that removes it. A failed add is undone in removing's order: the
  seed deleted wherever it may have been sent, then the record, then the passkey dropped. The record
  is deleted only when every host that may hold the seed took the delete or answered holding none;
  otherwise it stays, and so does the passkey, and the error, `NotUndone`, says where the seed may
  be, so the backup can be removed later.
- **Listing:** any device holding the seed reads the `backup/` entries of the Profiles folder. A
  plain entry there, or one that does not open as a record, is skipped.
- **Unlocking** only reports: it starts, writes and drops nothing. It says what it finds only when
  it knows.
  - A main passkey gives its seed with nothing read, so no host learns when a person opens the app,
    and a host that is down locks nobody out.
  - A backup reads its folder, from the hosts given and every host the folder names. The seed in its
    locked `seed` entry is the person's: followed one step, never further. No host given is its own
    error.
  - "Not found", naming the hosts asked so the person can name another, only when every host asked
    answered and none holds the folder.
  - "Removed" only on a deleted `seed` entry, a closed folder (every key ended), or every host the
    folder names answering with no seed. A plain entry at `seed` is no seed: it is skipped.
  - Anything else is "Cannot reach", naming the hosts that did not answer.
- **Removing**, in this order:
  1. Read the backup's folder: every host it names must answer.
  2. Delete the `seed` entry with the record's key, only at the hosts that hold a live one. A host
     that answers holding none is done already. Each that holds it must take the delete.
  3. Then delete the record.
  4. Then drop the passkey at its manager.

  While the first two steps fail, the seed is deleted where it can be, and the record and the
  passkey stay, to try again: the record holds the only key that deletes the seed without the backup
  passkey.

The two locked bodies, each locked with its folder's present folder key. Byte strings are base64url
without padding.

- `backup/<id>`, in the Profiles folder; `<id>` is 16 random bytes in lower-case hex:

  ```
  { "key": "<the id of the backup folder's access key>",
    "secret": "<that key's secret>",
    "folder": "<the backup's folder id>",
    "hosts": ["<each host of the backup's folder>"],
    "passkey": "<the backup passkey's id>",
    "made": <ms since 1970> }
  ```

  The key lets any of the person's devices delete the seed; the folder and its hosts find it; the
  passkey's id is what is dropped; `made` orders the list. The key has `write` alone, so it has no
  note: it deletes the seed and never opens it.
- `seed`, in the backup's folder, signed by its one key:

  ```
  { "seed": "<the person's 32-byte seed>" }
  ```

No main key is stored. The only secret that gives main keys is the seed, locked in the backup's
folder, which only the backup passkey opens.

## Conversations

Two profiles write to each other: a conversation of two members, its items at one host, on the
standard's conversations package, unchanged (`startItem`, `messageItem`, `addItems`, `readItems`,
`openItem`, `viewConversation`, `knock`, `leaveKnocks`, `flagMembers`, `listKnocks`, `unlockKnock`,
`removeRequest`, `removeKnock`). A message carries any body, the main way `{ "text": … }`, and no
files yet.

- **Every function takes an access key of the profile, never the seed or the main key:** its folder
  id, its id and the key, with the hosts the folder is read at (`Speaker`). What it may do is its
  rights, and what it opens is its note's knock secrets. So the app passes its own key, and an AI
  app's connector, later, the key it was handed, through the same functions.
- **Start** (`startConversation`), with one other profile: at a host that profile's entry names, so
  its app does not have to follow a knock elsewhere; one both profiles name where there is one,
  since the other's app looks for the starter's profile entry where it reads the conversation. The
  start and the first message are made first and go in one request, then each member is knocked
  with one knock, left at every host its folder names, its own included, so every one of its
  devices finds it at any of them.
- **Write** (`writeMessage`), into a conversation the profile is in. Then every member's flag rises
  at every host its profile entry named at the last read, the writer's own too, so the person's
  other devices hear of it. Each item a key signs gets a later time than its last in this process:
  a message whose signed text already counts counts for nothing, so two with the same words must
  differ.
- **Knock again** (`knockMember`): a member of a conversation the caller holds, from its profile
  entry read again, at every host it names now. For a knock a host did not take: without it, that
  member never hears of the conversation there.
- **Start, write and knock again run one at a time,** as the folder steps do, so two calls sharing
  one list of pieces never take the same piece.
- **Read** (`readConversations`): the profile's knocks listed at every host its profile entry names,
  each opened with the key's note, and the conversation it leads to read at its host with only the
  items that count (the standard's `viewConversation`). One whose start does not name two members,
  this profile one of them, is not opened and is reported with the knocks that do not open, before
  any member's profile entry is read, so a start naming thousands reads none. Each member's profile
  entry is read again at each read, with the same checks as a folder's own read, so a key ended
  since stops counting from its end, and a host that does not answer is given back with the
  conversation (`failed`). Each message comes with the profile entry it was checked against, for the
  caller to keep: the owner's signed word that the key was live then.
- **Read one** (`readConversation`): a conversation the caller holds, by its host and key, with no
  knock listed or opened, for a screen to read again only what news names. It takes the members'
  profile entries the caller kept, and checks a member against the one kept where its entry is no
  longer found, or is a delete, or is older: a member whose folder is gone does not erase what it
  wrote.
- **Reading goes only to hosts the person agreed to:** the profile's own, the conversation's, and
  those the caller names in `follow`. A knock leads to a host its sender chose, and a member's entry
  names hosts its owner chose, a private address among them; reading there tells that host the
  reader's network address and when it read. So a knock to another host is held back, reported
  with its host (`held`), and a host a member's entry names is not asked, reported with the
  conversation (`held`), until the caller follows that host.
- **News** (`news`): which conversations have something new since the cursor the caller gives, by the
  profile's knock id for each, and the cursor for next time, one place a host. Each device keeps its
  own. It only lists, at the hosts given, and a host gives a knock whole once, then only its id and
  flag time, 89 bytes, so asking often is cheap.
- **Removing a knock** (`removeKnock`) is how a person blocks: its id is closed at every host the
  profile entry names, for good, so the conversation stops showing and no knock or flag under that id
  is taken there again.
- **The inside keeps nothing past the process:** the caller keeps each conversation it reads
  (`Conversation`, its host and key among it), the profile entries, its cursors and the hosts it
  follows.

**Pieces.** Our host, host-next, charges for both halves of a conversation: a knock with one piece,
an item from its conversation's balance, which pieces fill. The caller passes pieces in by host, as
a piece spends only where it was sold, and the lists change in place. A piece leaves its list once a
host took what it paid for, or refused it as a piece, spent before or not one it sold, since no host
will ever take it; then the next one goes. Any other way a step ends, its piece stays. Making pieces
is the credits part.

- A start needs one piece at the conversation's host, for its balance, and one for each knock,
  counted before anything is sent; short of them, `NeedsPieces` says how many more each host needs.
  At host-next's prices one piece pays the start, the first message and about 34 short ones more.
- While the host refuses an item for its conversation's balance, one more of the pieces given at its
  host goes in and the item is sent again, the start's keeping those its knocks need; with none
  left, `NeedsPieces`.
- Once a piece went into a new conversation's balance, an error comes as `Unfinished`, with the
  conversation, so the caller can go on with it: read it, write the first message again if it is not
  there, knock a member again. A knock a host's pieces could not pay for is reported, not thrown.

Its limits:

- **Every host is taken to charge as host-next does:** a knock's piece in its header, the balance
  filled at its own route, `/credits/spend`, and its words for a piece or a balance refused.
- **A member is checked only where the reader finds its profile entry:** the conversation's host,
  the reader's own and the hosts followed. Where none holds the starter's folder, nothing in the
  conversation counts for that reader; start avoids it where the two profiles share a host. Finding
  folders through an index is a later part.
- **Only reading one conversation takes the entries kept:** `readConversations` checks a member whose
  folder is gone against nothing.
- **Where a member's folder is gone, the entry kept decides:** a key it lists, not ended, still
  counts.
- **A key's end is its owner's clock and a message's time is the conversation host's:** around the
  end, the host's clock decides which side a message falls.
- **A folder closed and started again still lists its earlier knocks,** and its new keys open them.
- **`writeMessage` trusts the conversation as last read:** a key ended since can still send what will
  not count.
- **A conversation is read whole at each read,** and `readConversations` opens every knock.
- **Of knocks under one id, the first listed is the one opened:** with two hosts, a broken knock at
  one can hide a good one at the other.
- **A flag a host did not take is not raised again:** the write says which.
- **A piece spent into a new conversation whose start is then not taken,** its host gone quiet
  mid-start, stays in a balance nothing uses.
- **A piece sent to a host that did not answer stays in its list,** though the host may have spent
  it.
- **News lists at the hosts given:** a host the folder moved to is missed until the caller gives it.
- **News is asked for:** host-next's pushes, which wake an app, are a later part.
- **A start, a write and a knock again send to every host the other member's entry names,** and a
  followed host is read: none is checked to lead to a public address, as the standard asks of a
  server, so the connector, when it is built, has to.

## What a device keeps

The inside keeps nothing. The test page keeps each passkey used on it, its id and its kind, neither
secret: finding asks for those, making excludes them, and a manager that gives no handle back still
has a kind. A passkey made whose secret did not come back is kept with the kind it was made with. A
list kept before passkeys had kinds, of bare ids, is left out.

## Limits

- **A device that knows its passkey shows the browser's window for it.** Chromium refuses a quiet
  ask that names passkeys, so only a device that knows none looks quietly.
- **A sign-in window the person closed looks like none found.** The browser can't tell them apart,
  so making a passkey is always the person's own choice.
- **A host's public feed shows the order entries arrive.** Writes close together for several of a
  person's folders can be guessed to be one person's. The spare means connecting an AI app writes
  nothing; nothing adds delays between other writes.
- **No wiping of memory:** JavaScript cannot promise the seed's bytes are erased.
- **The standards' code was tested in Node only.** The test page is where it is seen working on
  phones.
- **A folder at hosts the device was not given looks unstarted there.** Telling which of a person's
  folders exist, on a new device, is a later part; until then, starting one there would start a
  second at those hosts.
- **Changing a folder's hosts is not built.** Doing it right needs credits at the hosts joining
  before a host being left drops the folder, so it comes after the credits part. A device follows a
  change of hosts another app made all the same: it reads every host any copy names and writes where
  the newest names. With the change come the backups following the Profiles folder, and writing
  again what ended keys wrote, which a host joining takes from no ended key.
- **A folder whose profile entry was deleted cannot be started here.** After a delete no host holds
  the counts, so a start at folder key 1 and knock key 1 would be open to keys of an earlier life
  that held them (the hosts README, Limits). Starting past the highest count is a later part.
- **A write can lose to a copy on a host it could not read.** A write goes on when some host the
  folder names does not answer, and says which: an entry that host holds at the same path, dated
  later, still wins there and wherever it is copied.
- **A clock more than ten minutes behind** reads every profile entry as dated ahead: each step stops
  and says so, until the clock is right.
- **Credits are given only in the tests.** A host that charges for writes, as host-next does, takes
  nothing for a folder with none: starting it fails, and adding a backup fails and is undone.
- **The backup's folder stays at the hosts the Profiles folder named when it was added,** and
  unlocking must ask one of those.
- **Removing a backup leaves its folder at its hosts,** without the seed. And it cannot help against
  someone who read the seed before: it stops later reads only.

## The test page

`test-page/` holds two pages, no design. The root, `index.html`, served at app.forest.foundation and
at every old path, shows one plain line, "Forest is being rebuilt for launch.", with a link to
https://forest.foundation, and runs no script.

The test page, `test/index.html`, at `/test`, is one bare page for a phone, and asks not to be
indexed. Its first line says that Forest is being rebuilt and that this is a test page. It finds,
asks for or makes a passkey and says its kind, unlocks it, shows the first of the 24 words, makes
the keys for a label and times each step, builds and checks a signed profile entry and a locked
entry in the page, and reads `GET /` of the hosts in `test-page/hosts.ts`, and a backup's folder
there when one unlocks. It writes to no host.

On app.forest.foundation, where the passkeys are the real ones, making one takes a second tap within
10 seconds, so one stray tap never makes a second passkey.

Their deploy settings are in `vercel.json`: the build; rewrites that serve the test page at `/test`
and the root at every other path without a dot, so old links land on its one line; and headers,
among them a strict Content-Security-Policy that lets the pages reach only those hosts, and a
Cross-Origin-Opener-Policy of `same-origin`, so no other site's window keeps a handle on them. The
Vercel project builds this repo's root, on Node 24.

**The old app's leaving.** The app served here before the rebuild left a service worker on every
device that opened it. `test-page/public/sw.js` takes its place: when such a device opens any page
here, it takes over at once, deletes every cache, unregisters itself and reloads the page, which then
runs with no worker. The pages themselves register none.

## Run it

Node 24.

```
./standard.sh                  # the standards' keys, hosts and conversations at STANDARD, built
./services.sh                  # host-next from services at SERVICES, into services/, for the tests
npm ci
npx playwright install chromium
npm run check                  # the types
npm test                       # node:test: getting in, the hold, the keys, the deploy settings, and
                               # the folders, the backup and conversations against host-next on
                               # loopback, with its pieces
npm run build                  # the root and the test page, into test-page/dist/
npm run test:browser           # Chromium with a virtual passkey that gives a PRF secret
```
