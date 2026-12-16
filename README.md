# The Forest app

## In short

- **What:** One way to use Forest: it holds your seed and puts the layers in one place. Some screens are still being built. It has two faces on one inside: screens for you, at app.forest.foundation, and a connector (an MCP server), at mcp.forest.foundation, so the AI you already use can search, post and message for you.
- **The part you have to trust:** an app holds your seed, so it could do anything as you. Ours is open source and runs in your browser, so you trust what our server sends each time you open it. Your seed lives behind a passkey on your device, and no server of ours ever sees it unlocked. Your seed, written as 24 words, opens in any other app.
- **Its services:** our host and our index. Using others is planned: today another index is a build setting, and the app cannot yet move a folder to another host.
- **Your AI:** gets its own key for each profile you share with it, and you can end it at any time. Which tools it may use is set in your AI app. The connector runs on a server of ours and works only with the keys you gave it, never your seed. It cannot give a handshake, since only your own key can, and it writes no review or report: what you say about another person, you say yourself.
- **This page** is the manual of the inside: long and exact. Its sections:
  - [Getting in](#getting-in)
  - [The hold](#the-hold)
  - [The keys of a profile](#the-keys-of-a-profile)
  - [The folders](#the-folders)
  - [Writing rules](#writing-rules)
  - [The list of started folders](#the-list-of-started-folders)
  - [The backup](#the-backup)
  - [The checks](#the-checks)
  - [Proofs](#proofs)
  - [Proofs for one reader](#proofs-for-one-reader)
  - [Conversations](#conversations)
  - [Credits](#credits)
  - [Listings](#listings)
  - [People](#people)
  - [Reviews and reports](#reviews-and-reports)
  - [Trust](#trust)
  - [Connecting an AI app](#connecting-an-ai-app)
  - [Morning emails](#morning-emails)
  - [What a device keeps](#what-a-device-keeps)
  - [Limits](#limits)
  - [The test page](#the-test-page)
  - [The screens](#the-screens)
  - [Run it](#run-it)
- **Try it:** open [app.forest.foundation](https://app.forest.foundation). The free face check is the way in.
- **Found a hole, or something unclear?** [Open an issue](https://github.com/foundationforest/app/issues/new/choose), or write to support@forest.foundation.

## What it is

The Forest app and its connector, being rebuilt as one product on one inside. The connector is the
MCP server through which an AI app acts in a person's profiles, with an access key the person handed
it. The inside is a TypeScript library that runs in a browser and in Node, on the standards'
[keys](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/keys/README.md),
[hosts](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/hosts/README.md),
[verifiers](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/verifiers/README.md)
and [conversations](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/conversations/README.md)
packages, unchanged, at the commit in `STANDARD`, and on the shapes format's own code,
`format/shapes.ts`, with the shapes' files, at the commit in `SHAPES` ([the format page](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md)).
app.forest.foundation shows the app's screens (`screens/`, The screens), a test page at
`/test` (The test page), a bare page that connects an AI app, at `/test/connect`, and a page that
makes and times every proof on the device, at `/test/proofs` (The proofs page). The connector is in
`connector/`, with its own README.

So far it builds getting in, the hold, the keys of a profile, the folders, the list of started
folders, the backup, the checks, a profile's verification proofs, conversations with message bodies
by the shapes format and handshakes in them, proofs made for one reader in a message and checked by
that reader, credits, a market profile's listings, connecting two people in People, reviews and
reports, the proofs on the index's lists, made and renewed when due, connecting an AI app through
the connector, which lists the profiles shared with it and reads and answers their messages,
morning emails, and what the new screens ask of the inside: the appearance and the waitlist, news
not yet opened on a device, what a check's gift came to, what credits buy, a backup added again, and
Start's look. Later parts add the connector's other tools and the screens.

## Getting in

- **A passkey's secret:** its PRF output for the salt `forest-seed-v1`, 32 bytes, never stored. The
  salt never changes. The password manager gives it only after the device's unlock. Only `unlock`
  turns a secret into the person's seed: a main passkey's secret is the seed, a backup's opens the
  folder that holds it (The backup).
- **Passkeys belong to the page's own host.** On `app.forest.foundation` the relying party is named
  "Forest". Anywhere else a passkey is made for that host and the relying party is named "Forest
  test", so it is never taken for the real one. Only a backup's user name adds "backup" and the day.
- **One person, one main passkey.** Nothing makes a passkey on its own: only the person's press
  does. The person picks one of two ways in:
  - `ask`, in the browser's own window: the passkeys the device knows, by their ids, or, knowing
    none, any Forest passkey of this relying party. The window also reaches a passkey on another
    device through its QR code.
  - `make` excludes every passkey the device knows, so a manager that keeps one refuses, and the
    person is told to pick another password manager or device. A manager that gives no secret, or
    one that is not 32 bytes, has its new passkey dropped.
- **Start looks before it makes** (`findOrMake`), one call for Start, from the person's press:
  - Knowing passkeys, it asks for those (`ask`) and makes none.
  - Knowing none, where the browser can look without showing anything when it holds none (Chrome's
    `uiMode: 'immediate'`, which `getClientCapabilities` names `immediateGet`), it looks first. The
    browser shows its window only when its password managers keep a Forest passkey, and the one
    picked gets in. None there is said at once, and one is made, which the person confirms in the
    browser's own sheet. "None" said after a second (`QUICK_NONE_MS`) is a window the person saw
    and closed: `NoAnswer`, and none is made. Called from anything but a press, `NotPressed`, and
    nothing is asked, as Chrome would say "none" at once.
  - Where the browser can't look first (Safari and Firefox, today), it makes one, as `make` does.

  The look reaches only this browser's own password managers, never a passkey on a phone, so `ask`
  ("I already use Forest", with the phone's QR code) is the way in for those (Limits).
- **Two kinds of passkey, said in its user handle,** which every sign-in gives back: 17 bytes, the
  kind's byte (1 for a main passkey, 2 for a backup), then 16 random bytes. The handle says it so a
  device that never saw the passkey knows its kind before it uses the secret.
  - Only where a manager gives no handle at all is the kind the device kept beside the passkey's id
    used. A handle in no known form is refused, even for an id the device knows. With no kind, the
    passkey is refused, never guessed: a backup's secret taken for a seed would open an empty Forest
    of its own.
  - A 16-byte handle is the form made before the rebuild, which says no kind. It is refused with its
    own error, which names the passkey. Nothing opens with its secret any more, so asking drops it
    where the browser can (`signalUnknownCredential`), and the error says whether it could.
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
  spare already listed, the first AI app on a profile is handed it with no write there; a later one
  writes that profile's entry first, since one spare is listed (`connector/README.md`, What a host
  can see).
- **Ids are not random.** Each is the first 16 bytes of HKDF-SHA512 of the main key's secret with
  `forest-app/key/<family>/<start>/<count>`: the family, the start of this life of the folder, and
  the count in that family and life, from 1.
  - So the family tells the app's keys from handed ones by the id alone. Which handed keys are
    taken is in the person's Profiles folder: each connection's record names its keys (Connecting
    an AI app).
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
  nothing counts. A plain entry may name files beside its body, the standard's (`fileOf`): each is
  sent once the entry is taken, to the hosts that took it (the standard's `upload`); a locked entry
  names none here. A change every host the folder names already holds as it is, the same body and
  files, or a delete, is not sent again; a locked one is held where the entry there, locked with
  the present folder key, opens to the same body. Its files are offered again, and a host that
  holds one answers so, at no charge. So on one host a write tried again after its answer was lost
  pays once (Limits). A write holds one change a path. No host taking the entries is an error,
  `NotTaken`, and it says which of two things happened (`known`): every host asked said no, as a
  host does, so nothing changed, and its words give each host's why; or one that was asked did not
  answer, or answered with no word of its own, so it may have been taken, and its words say to look
  before trying again. No host taking a file once the entries are written is `FileNotTaken`, told
  apart the same way: the entry is written, and that file is not where every host sent it said no;
  where one did not answer, whether it holds the file is not known, and the error says to try again. A
  write goes on when a host the folder names does not answer, and gives back the hosts it could not
  read (Limits). An access key the profile entry lists with `write`, not ended, writes plain entries
  the same way, on the same code (`writeEntriesAs`): what an AI app writes with the key handed to
  it. A closed folder refuses it (`Closed`), and a key not listed so (`NoRight`). Files already at
  the hosts can be named again without being sent (`kept`), so a change keeps a listing's photos.
- **End a handed key:** one profile entry that ends it and lists the next spare, so a spare is
  always listed for the next AI app. The standard's `endKey` moves the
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
- **Its balance** at one of its hosts (`balanceOf`), in millionths of a credit: the host answers it
  only to a key the profile entry lists with `write`, so it is read with the app's key of the
  folder's present life, found from the profile entry that host holds (the host's client's
  `balanceAt`). A host that profile entry no longer names is `NotStarted` there, and nothing signed
  is sent to it; a balance that is no whole number from zero up is `HostSaid` `bad_answer`.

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
- **The list of started folders is written first thing at each opening,** before anything else is
  written. The caller gives `writeStarted` every folder this device knows, those it started, kept on
  the device, and those it read from the list, not only the new ones; it writes only when the list
  lacks one. A folder started in this opening waits for the next: a write to the Profiles folder
  right beside its first entry would tie the two in the host's feed.

## The list of started folders

A new device has only the seed. It finds the Profiles folder from it, but not which other folders
the person started, nor where they live. So the Profiles folder holds one locked entry, `folders`,
that lists each folder the person started, its label and its hosts (`inside/started.ts`):

```
{ "folders": [ { "hosts": ["<each host of the folder>"], "label": "<its label>" }, … ],
  "pad": "<spaces>" }
```

- **Sorted by label,** each folder's hosts sorted. A label is any text, not empty and well formed,
  in no set pattern: folders of every kind have labels of their own forms. Each folder has 1 to 8
  hosts, each an origin as the standard's `normalizeOrigin` leaves it, none twice. The Profiles
  folder itself is not listed.
- **Padded:** a locked entry shows its size, so the body's canonical text is filled with spaces, in
  `pad`, to 16,384 bytes, or to the next multiple of it once the list outgrows that. A list of one
  folder and one of about a hundred are the same size.
- **Read** from the hosts given and every host the Profiles folder names: the list from the hosts
  that answered, and the hosts that did not, since one could hold a newer list. Nothing listed yet
  is an empty list. `NotAnswered` only when no host that holds the Profiles folder answered;
  `NotStarted` when every host asked answered and none holds it.
- **Written** from one read: each folder given whose label the list lacks is added, and the list is
  sent only if one was. A listed label is no change, whatever hosts it comes with: every device
  gives every folder it knows, and one holding an old copy must not write it back. Every host the
  Profiles folder names must answer the read (`NotAnswered`). Nothing is taken off: a closed folder
  is still started.
- **Requests:** a write reads each host, then sends one locked entry in one request to each host the
  Profiles folder names. A host that answers `older` holds a list another device wrote meanwhile:
  the write reads again and applies again, up to three rounds in all. A host still answering `older`
  after them is in what the write gives back, and the next opening adds what its list lacks;
  `NotTaken` only when no host took it. Nothing added, nothing sent: the read alone.
- **Fields this app does not know,** perhaps from a newer version: a reader ignores them and uses
  label and hosts; a writer refuses (`UnknownList`), so nothing a newer version wrote is lost. A
  plain entry, or a folder not as above, is `UnknownList` to both.
- **Nothing scans labels.** A folder missing from the list is found when the app tries to start it
  (Limits).

## The backup

A backup is a second passkey, of kind backup, kept in another password manager or on another
device, that opens the person's Forest when their main passkey is lost. Its seed opens only the
backup's folder: the Profiles folder of that seed, which holds the person's seed in one locked
entry.

- **Adding**, in this order:
  1. Before the person's tap, `beforeBackup` reads the Profiles folder. It must be started:
     otherwise `NotStarted`, as for 24 words from another app, and no passkey is made. Every host it
     names must answer. It gives the backups it records, oldest first.
  2. The caller makes the passkey, of kind backup, in the person's tap, before anything else is
     read, so the browser still counts the tap. It is named "Forest backup 2026-12-11" for the day
     it is made ("Forest test backup 2026-12-11" off app.forest.foundation), every passkey the
     device knows and every recorded backup's excluded, so a manager that keeps one of them refuses
     (`SameManager`) and the person can use the one it keeps. A passkey that is not a backup is
     refused, and never dropped.
  3. Read the passkey's own folder. Started, it is a backup already (Adding again, below). Not read
     at every host asked, `NotAnswered`, and the passkey is kept.
  4. Read the person's Profiles folder: every host it names must answer before anything is written.
     The backup's folder goes to those hosts.
  5. Write the record, `backup/<id>`, in the Profiles folder.
  6. Start the backup's folder: its first profile entry and its `seed` entry, in one request. It has
     no label, takes no knocks and lists one access key, with `write` alone.

  It is done when at least one host took both, and none refused them. The record comes first, so no
  backup exists without the record that removes it. A failed add is undone in removing's order: the
  seed deleted wherever it may have been sent, then the record, then the passkey dropped. The record
  is deleted only when every host that may hold the seed took the delete or answered holding none;
  otherwise it stays, and so does the passkey, and the error, `NotUndone`, says where the seed may
  be, so the backup can be removed later. A passkey is dropped only when its own folder was read and
  held nothing.
- **Adding again** with the same passkey finishes what an add cut short left, as a page closed
  midway:
  - a record that names the passkey, its folder not started: the folder is started from the
    record's start time, so with the record's key, and the record given back. Neither the record
    nor the passkey is undone, whatever fails;
  - a backup whole, its record naming the passkey and its folder holding this seed: given back as
    it is, nothing written;
  - a passkey whose folder is started otherwise, another Forest's backup or one removed:
    `AlreadyABackup`, nothing written, and the passkey not dropped.

  A second try needs the passkey: the caller keeps a made passkey's id before adding, as it keeps
  each one used, and asks for it again.
- **The day stays in a backup's name.** Two backups of one person can sit in one manager: one
  removed, or undone, where the manager ignored the drop (`signalUnknownCredential` is a request),
  or one made on a device that did not know the other's id, so did not exclude it. The day, which
  the list gives as `made`, is how the person tells the live one from the one to delete by hand.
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

## The checks

A person proves at a verifier that they are one real person, by their face or a government ID, and
the verifier signs for their number at it: a verifier's signature, which the app keeps in the
person's Profiles folder. A new signature also brings a gift of credits at a host, which is how a
new person pays for their first folder, so this runs before the person has any folder. A verifier is
any that answers the Forest Foundation's verifier's API
([services](https://github.com/foundationforest/services/blob/30ca079f6f4e32276c8485e04d709b21573da6d1/verifier/README.md#its-api),
at the commit in `SERVICES`); its address is passed in, and the inside names none.

- **What a verifier offers** is read from `GET /` at its address (`readVerifier`): its name; its
  three keys, face, ID and strong, with the names of their facts; the texts an app shows before each
  step (each check's consent, the line the person ticks, the right to cancel, what deleting a face
  means); whether the ID check is for sale, at what price and for how many tries; the strong way's
  countries, each with its government step; and, with gifts, their host and each check's credits.
  The photo way takes a document of any country the verifier's provider reads, so it lists none.
  Taken only in its form: each key's facts a list of texts; its five texts, texts; free face checks
  open yes or no where it says (`face.open`), and open where it says nothing; the ID check for sale
  and in test mode yes or no, its tries a whole number from one, its price none or an amount and a
  currency; each strong way a country with one government step, and any tries of its own a whole
  number from one; and a gift's host an origin, its three amounts numbers from zero up and its
  sponsor text. `checkTexts` gives the five texts by their keys in `GET /`, word for word:
  `face.consent`, `face.deletion`, `consent`, `agree` and `id.cancelRight`. The price is as the
  verifier serves it, in Stripe's smallest unit, or none till Stripe says it.
- **A verifier is taken only under its own name:** the host of its address
  (`verifier.forest.foundation` at https://verifier.forest.foundation), or the name the caller says
  it expects. A verifier answering another's name would learn the person's number there, and
  whoever holds a number can use its free face check and ask to delete its face.
- **The number at a verifier** is the standard's `verifierNumber` of the seed and the verifier's name,
  sent as decimal text. Each call that names the person takes the seed and makes the number again,
  so only the number leaves the device.
- **Each step is its own call,** since the person leaves the app for the check's page and comes
  back, maybe after a reload. What must survive between steps is given back as plain JSON for the
  caller to keep; the inside keeps nothing. Every page the person is sent to is https.

  | Step | Call | The caller keeps |
  |---|---|---|
  | Open a face check | `openFaceCheck`: the page to go to | `{ sessionId, salt }` |
  | Finish it | `finishFaceCheck`: the face signature, with its facts list, and the gift | what it gave back, locked, on the device, the moment it arrives |
  | Pay for an ID check | `payIdCheck`: Stripe's own page, which sends the person back to the `returnUrl` given | `{ payment, salt }`, before the page opens: the payment comes back nowhere else |
  | Pay for it in a frame | `payIdCheckInFrame`: the address of the verifier's payment page, `GET /id/pay` with Stripe's client secret after `#`, to frame in the app's page | `{ payment, salt }`, before the frame opens |
  | Open it | `openIdCheck`: the way and the document's country, never its type, which the check's page asks; it gives back the check's page and the tries the payment has left after it, a whole number from zero up, else `bad_answer` | `{ payment, salt, sessionId }` |
  | Finish it | `finishIdCheck`: each signature, with its list, or null, and the gift | what it gave back, locked, on the device, the moment it arrives |
  | Cancel it | `cancelIdCheck`, until its price is taken | nothing |

  What a finish gives back, the signatures and the gift, is kept on the device until the gift is
  redeemed and the signatures are kept: the facts list and the gift exist only in that answer, and
  the verifier gives them again for one hour only, asked again with the same check. It is kept
  locked, as one text: `lockFinished` makes it from the signatures and the gift's ticket, and
  `openFinished` opens it again, with the seed alone (What a device keeps). A new signature that
  comes with no facts list is `bad_answer`.
- **A signature is taken only when it is this person's at this verifier:** its name the offer's, its
  number the person's there, its key the offer's for its kind (face, ID or strong), and it checks
  (the standard's `checkSignature`: its key signed it, under its name, in its one spelling). So
  when a check finishes, in what the verifier holds, and before keeping; reading kept ones, with no
  verifier at hand, takes those that check and hold the seed's number at their own name. A verifier
  can never hand over another person's valid signature to be kept as this one's.
- **What the verifier holds** for the number (`verifierHolds`): its face signature, every ID and
  strong one, each without its facts list; the free face tries left; and a face deletion waiting.
  On `face_kept` the verifier's provider already keeps the person's face and opens no face check: the
  face signature is fetched this way, not by a new check.
- **Deleting a face** is asked (`deleteFace`) and undone (`undoDeleteFace`) while it waits its 28
  days.
- **Every refusal keeps its code,** so a screen can say what happened, never showing the code. Every
  code the app knows is in one list, `CHECK_CODES` (`inside/check-codes.ts`): the verifier's own,
  from its list (`verifier/src/codes.ts` in services, which `./standard.sh` copies to
  `verifier/codes.ts`, not committed), `under_18` and `face_young` among them, and the inside's
  `bad_answer`. A code
  not in the list still comes through, as itself, marked unknown. The verifier's refusal is
  `VerifierSaid`, with its status and its code (the verifier's Its API), and `unknown` for a code
  not in the list: `not_approved` means ask again once the person is done, `expired` means open a
  new check. An answer the inside cannot use,
  one lacking what the step needs (a session, a payment, a signature, a new signature's facts list),
  a page that is not https, a signature that is not this person's, or an offer not in its form, is
  `VerifierSaid` with the inside's own code, `bad_answer`, which neither service answers. The host's
  is the host's client's `HostSaid`, with its code, and `bad_answer` when it took a gift and said no
  whole number of millionths above zero, or gave a balance that is no whole number from zero up. So
  an app never drops a ticket the host added nothing for. A gift the verifier did not give is
  `{ error }` beside the signature, never a refusal of it: `no_gift`, `bad_gift` or `given`.
- **The gift** is asked with each finish, when the verifier gives gifts. Its reference is made from
  the check's salt and the Profiles folder's id (the client's `giftReference`), so the verifier never
  learns the folder. The salt is made when the check opens and kept with it, so a finish asked again
  names the same reference. The ticket that comes back, kept as `{ host, ticket, salt }`, is redeemed
  into the Profiles folder's balance (`redeemGift`, the client's), which a host takes for a folder it
  does not hold yet, and only at a host the caller names as the person's own: redeeming sends the
  folder's id there, and a verifier must not choose where. Redeemed before, as when its answer was
  lost, it adds 0.
- **The order is: check, gift, start the Profiles folder, keep the signatures.** The gift pays for
  the folder's first profile entry (The folders, Start), and a signature is kept only in a started
  folder (`NotStarted` before).
- **A check's signatures are kept in one write** (`keepSignatures`), each locked in the Profiles
  folder with its present folder key, by the app's key, at the path the standard's `signaturePath`
  makes: `signature/<16 random bytes in lower-case hex>`. Locked, because the number is the same for
  all of a person's profiles; random, so the path names no verifier and two devices never write to
  the same one. Its body is exactly the standard's fields of the signature, nothing else a verifier
  added, its facts list there when the answer that signed it gave one:

  ```
  { "key": "<the verifier key, 64 hex>", "name": "<the verifier's name>",
    "number": "<the number at it, decimal>", "facts": "<decimal>",
    "signature": "<64 bytes in base64url>",
    "factList": [{ "name", "value", "salt": "<decimal>" }, …] }
  ```

  A signature kept already, by its 64 bytes, is not written again, unless this copy brings the list
  that one lacks: then it takes its path, since the list is what shows the facts.
- **Any device reads them back** (`keptSignatures`): each entry under `signature/` that opens with
  the seed's folder keys and holds a signature taken as above. Any other is skipped.
- **The standard's verifiers package is loaded when a signature is first checked,** not with the
  page: it brings snarkjs, about half a megabyte, and compiles WebAssembly as it loads (snarkjs's
  blake2b, for its proofs), so a page that checks nothing loads none of it.

**One state and one continue, for the screens** (`inside/check-steps.ts`, `check-state.ts`,
`check-kept.ts`). The steps above run in the order above behind a few calls, so a screen never needs
to know which step was open. Each takes what the checks need (`ChecksAt`): the offer, the person's
hosts, a keeper and the one page every check and payment sends the person back to. The screens give
the site's root; the verifier takes a page on any origin it lists for apps (its `APP_ORIGINS`).

- **The keeper** holds the checks' one locked text between steps (What a device keeps) and gives
  turns: each call below runs alone in its turn, across a device's tabs where it can, so two calls
  never finish one check twice.
- **The state** (`checksState`): where the person stands with each check, from the device's text, the
  signatures kept in the Profiles folder and what the verifier holds, read together. So a device
  that keeps nothing still gets it right: what is kept comes from the folder, and what the verifier
  signed that no folder keeps is under way.

  | Check | States |
  |---|---|
  | Face | `none`; `under_way`, a check open (with its page) or signed and not yet kept; `kept`; `refused`, with its code (with nothing on the device, the free try used and no face signature is `face_tries_used`). Each with the free tries the verifier has left |
  | ID | `none`; `paid`, a payment kept and no check opened on it; `under_way`, a check open (with its page) or signed and not yet kept; `kept`; `refused`, with its code. The three with a payment say the tries it has left and whether cancelling still releases its hold |

  A payment on the device shows before a signature kept, so it can still be cancelled. `paid` means
  kept from before Stripe's page: whether Stripe holds its money shows when a check opens, as
  `not_paid`.
- **What the gift came to** (`gift` in the state), once a check finishes, from what happened, never
  from the offer. It names its check, and stays until another check opens:
  - `added`, with the millionths the host added, or null where the host had taken that ticket
    before, its answer lost, so the credits came by an amount not known here;
  - `waiting`: its ticket not yet redeemed, as when its host did not answer;
  - `none`, with why: `none_offered` where the verifier gave no gift, `held` where the signature
    came from what the verifier held, the verifier's own code (`no_gift`, `bad_gift`, `given`), or
    the host's code where it refused the ticket.
- **Continue** (`continueChecks`), called once the passkey answers on any return or reload: a check
  open is finished and its answer kept at once, each gift redeemed, the Profiles folder started and
  the signatures kept, those the verifier holds and no folder keeps among them; then the state. A
  check the person is not done with stays under way. Called again, it finds nothing left. A gift
  whose host refuses it is dropped and the signatures kept still; one the host did not answer stays
  for next time.
- **The steps that send the person away** answer the page to go to: `beginFaceCheck` (where the
  verifier holds a face signature already, it is kept, and the state answers instead),
  `payForIdCheck`, kept before Stripe's page opens, `payInFrame`, kept before its frame opens, and
  `beginIdCheck`, on the choice the payment was made on or a new one: a way and a country, never the
  document's type. A check's page comes with whether it can be framed (`frame`). A check already
  open answers its own page, opening none. `dropIdCheck` cancels the payment and forgets it;
  `dropFaceCheck` forgets a face check under way or its refusal.
- **A refusal is the state:** one at a finish, or at opening an ID check, is kept as that check's
  refusal, its code passed through, with the tries the payment has left: none after one that ends it
  (`known_person`, `known_document`, `known_face`, `under_18`, `payment_used`, `not_paid`,
  `check_ended`), else
  as the verifier last said. A server failing, an answer that is not the verifier's, and a face
  check that would not open are thrown.

**In a frame, with the return address as the door** (`inside/check-frames.ts`). The payment page
and a check's page can open in a frame of the app's page, so the person never leaves it. A frame
ends by its own page's message, from that page's origin and from that frame alone; a message from
anywhere else is never read. Where a frame cannot carry on, the person goes by the door: the same
page opened on its own, which sends them back by the return address, as with no frame.

- **Paying in a frame:** `payInFrame` keeps the payment and answers the address of the verifier's
  payment page (its README, The payment): Stripe's form on the verifier's own page, which the
  verifier lets only its apps frame, and which says `payment_done` to the app once the person has
  paid. `watchPayment` resolves `done` on that message from the verifier's origin and that frame;
  then `beginIdCheck` opens the check. The frame needs `PAY_FRAME_ALLOW`, `payment`, for Apple Pay
  and Google Pay.
- **A check in a frame:** a step's page with `frame: true`, framed with `CHECK_FRAME_ALLOW`, `camera;
  microphone; fullscreen; autoplay; encrypted-media`, as Didit's own example frames it.
  `watchCheck` resolves `done` on Didit's `didit:completed`, whatever status it gives, and `left` on
  `didit:cancelled` or `didit:close_request`, from the page's origin and that frame. At `done`,
  `continueChecks` finishes the check, as on a return. Didit's own last screen says the person is
  verified before the verifier has judged, so the app never waits on it and never says it: the
  check's state does. At `left`, the check stays under way and its page opens again.
- **Every page frames but one:** the strong way in a country of identity apps (Smart-ID, BankID,
  MitID and the like) leaves for the person's app, so its page comes with `frame: false` and opens
  on its own. `governmentStep` says, for a country, whether the strong way there is a register (its
  id) or identity apps (their ids), or null where the verifier lists none, so the screens can show a
  switch for it; their plain names are the screens' words.
- **The door** (`door`): a frame that says nothing within `ANSWERS_WITHIN_MS`, 20 seconds; for the
  payment page, which says nothing before the person has paid, that is a frame with no frame
  inside it by then, Stripe's form; and for a check's page, a camera the app's origin is refused,
  now or while it runs, as the browser keeps a refusal made inside its frame. At the door, a
  check's page is opened on its own; a framed payment is dropped (`dropIdCheck`, which releases its
  hold if the person paid after all) and paid again on Stripe's page (`payForIdCheck`). A watch
  takes a signal too, which ends it as `left`, for the screens' own way out.
- **What the app's page lets in:** only frames from the verifier and from `https://verify.didit.me`
  (`frame-src` in `vercel.json`); no outside script enters it. Stripe's script runs in the
  verifier's page, inside its frame.

**How the app gets the host's client.** The gift's side at the host, and paying in conversations, is
the host's own client, `host/client/client.ts` in services, unchanged, at the commit in `SERVICES`:
the same pin the tests run the host and the verifier at. `./standard.sh` copies it to `host/client.ts` (not committed),
where its imports are the app's own: the standards' keys, hosts and conversations at `STANDARD`,
and `@cloudflare/privacypass-ts` 0.9.0, as the host pins it. The deploy runs `./standard.sh` too,
so its build has the client, and the test page's bundle holds it, Privacy Pass and its sjcl with it:
the browser test runs it in Chromium, making a gift's reference, redeeming its ticket at a host on
loopback and building a piece request.

## Proofs

A check gives the person a verifier's signature, kept locked in their Profiles folder, where nobody
else sees it. What a profile shows the world is a verification proof for each verifier key the
person holds a signature of, made on the device for that profile's folder and kept there, plain, at
the standard's place
([verifiers](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/verifiers/README.md),
The verification proof). Until the app makes them, no profile is verified to anyone.

- **Made in the start itself** (`startMarketProfile`, `startPeople`, `inside/start.ts`). A market
  profile's or People's start makes a proof for each verifier key the person holds a signature of,
  before anything is sent: a proof needs only the seed, the label and a signature. The proofs go in
  the start's own request, after the profile entry, written with the app's key at that entry's time,
  so the folder shows them from its first moment, and a host that asks funds the request once, for
  all of it (Credits). The caller hands in what proving takes (`Proving`) and cannot leave it out.
  The call gives back the verifier keys whose proofs the folder holds (`proofs`). With no signature
  kept, nothing heavy starts and none is owed. Where reading the signatures or proving fails, the
  folder starts all the same and the call says why its proofs are owed (`owed`): the next call that
  makes the proofs on the index's lists brings them, before any other (Trust). A slow run is
  waited for, as every run is: the 60 s below ends a run on several threads that makes no proof,
  not a slow one. A folder some host
  holds started already is given back with the proofs it lacks made and kept, as below: none where
  it holds them. A page closed while proving starts nothing.
- **What is made** (`makeVerificationProofs`), for one started profile, by its label: a proof for
  each verifier key the person holds a signature of in the Profiles folder (`keptSignatures`), from
  any one of that key's, at `proof/verification/<key>`, its body `{ name, profileId, version: "2",
  proof }`, made by the standard's `verificationProof` for that label's folder. A call keeps all it
  makes in one write, with the app's key, paid as every such write is (`writePaid`): tried first,
  and funded from the stock only where a host refuses it for lack of credits (Credits). The Profiles
  folder shows none.
- **Nothing heavy starts until a proof must be made.** A call reads the profile's folder first, and
  is refused there when it is not started (`NotStarted`), closed (`Closed`) or its profile entry
  states another label. Then it reads the person's signatures: they are what say which keys need a proof.
  Where every key has a proof naming this profile's id, it stops: no worker, no setup, nothing
  written. Otherwise it checks the proofs there of the version this app makes, on one thread, and
  makes the missing ones and those that failed.
- **A proof is left only when it is the profile's own:** it names this profile's id, which is
  compared because a proof does not show that its folder is its seed's own (the verifiers README,
  Limits). One of version "2" must also check, on a call that has a proof to make (Limits); one of a
  version this app does not know, which a newer app made, is left unread. Any other is replaced.
- **Read as anyone's app would** (`readVerificationProofs`), from a folder id, at the hosts the
  caller names and no other, as conversations reads; it gives back the hosts a copy names that it
  did not ask (`held`). The label is the one the folder's profile entry states, and each entry under
  `proof/verification/` is checked by the standard's `checkVerificationProof` for that folder, on one
  thread. A proof made for another folder checks for none.
- **A reader's trust is explicit.** The caller hands in the verifier keys it trusts, each with the
  name it knows its verifier by and, a setting beside it, which of its facts are a person's name
  (`Trusted`; People), and each proof says whether its key is one of them. A verifier's name is
  shown only from that list, never from the proof: any key can sign under any name. Ours are the
  default (`trustedOf`).
- **Threads:** up to four, never more than the device's cores (`provingThreads`); one where the
  browser says the device has less than 4 GB of memory (`navigator.deviceMemory`); and one from then
  on where the mark is found set. Every browser takes this rule, WebKit too. The mark is one bit: set
  while a run on several threads is under way, cleared when it ends or the page is hidden
  (`pagehide`). Found set at the next start, it means the browser ended a run and the page with it. A
  run on one thread never touches it, so it stays set; a run whose WebAssembly could not get its
  memory (`RangeError`) leaves it set too, and so does a run cut for time (below). Checking is always
  on one thread.
- **A run on several threads has 60 s for its first proof** (`FIRST_PROOF`, `inside/fallback.ts`),
  from its worker's start to its first proof, counted while the page is visible: a phone that
  suspends a page in the background suspends its run with it. When they pass, its worker is ended,
  the mark is set (`NoProofInTime`), and the same proofs are made again from the start on one thread,
  inside the same call: the caller waits longer, never forever. A run on one thread has no limit. The
  worker on several threads takes a copy of the setup's bytes, so the page still holds them for the
  run on one, with no second fetch: while it runs the page holds them twice, 6.1 MB for the
  verification setup and 17.7 MB for the facts setup. A first proof that fails ends the wait too: the
  call fails, as any run's failure does. The net is there because snarkjs waits for every thread it
  starts to answer, with no limit of its own: a thread that never starts holds the run forever, and
  nothing in the page says so. #90 saw that in Playwright's WebKit and gave every WebKit browser one
  thread. The cause was the browser test's own routes: WebKit hands them the `blob:` URLs snarkjs
  starts its threads from, which Chromium never does, and they aborted them. Let through, as the
  test now does, the same WebKit 26.6 made a verification proof on two threads in about 1.1 s, and a
  real iPhone 17, also WebKit, made every proof on four on Dec 12: a reports proof of 24 labels in
  11.4 s, a trust proof in 0.6 s, a verification proof in about 1 s. No reason is left to keep WebKit
  on one thread.
- **Why 60 s.** In headless Chromium on a 4-core machine, about as fast as that iPhone at the
  verification proof, the first proof from the worker's start took 1.0 to 1.3 s on four threads and
  1.4 to 1.6 s on two for a verification proof, and 3.1 to 3.7 s on four and 5.2 to 5.4 s on two for
  a facts proof, the slowest first proof the app makes on several threads. 60 s is eleven times that,
  so a phone ten times slower still makes it, loading the worker's code on a first visit with it. A
  longer limit costs a device that hangs only once, as the mark is then set; but a person who leaves
  the page before it passes clears the mark (`pagehide`) and waits again on their next visit, so the
  limit stays near what a person waits (Limits).
- **Off the page's thread.** In a browser the inside checks and proves in a worker of its own
  (`inside/prover-worker.ts`), started for one step and ended after it; snarkjs starts its threads
  from there, from `blob:` URLs. A worker that stops, or sends a message that cannot be read, ends the
  run (`ProverStopped`). In Node, as in the tests, both run in the process, and the
  call ends snarkjs's threads when it is done; Node does not hold the thread count, as snarkjs takes
  the machine's cores there, so the rule's number is only reported.
- **The setup is fetched when first needed:** the verification setup's two files, 6.1 MB, from the
  address the caller gives (`inside/setups.ts`, the app's own `/setups/`), through the caller's
  reach, once a proof must be made, and once a call; their bytes are handed to the worker.
- **Runs take turns,** and checks with them: in one page or process always, in a queue of the
  inside's own, and across a device's tabs where the browser has `navigator.locks`. A call made while
  another runs waits for it, then finds what it kept.

**The caller's rules.**

1. One profile per call. A start makes its folder's proofs itself, so the caller asks for none
   there; `makeVerificationProofs` is for a started folder that lacks them, as the test page's Make
   asks. It never asks for two profiles in one go: each run holds the device's memory for as long
   as it proves.
2. The caller keeps the mark where it outlives the page, in the browser's local storage, and hands
   it in (`Mark`, What a device keeps). The inside sets and clears it; the caller only keeps it.

## Proofs for one reader

A profile's folder shows that it is verified (Proofs). Some things are shown to one person only: a
name, to connect, or a check the folder does not show. Those travel in a message's body as the
shapes format names them, `verificationProof` or `factsProof` ([Messages](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#messages)),
each made on the device for the reader's folder id at one time by the standard's
`verificationProofFor` and `factsProof` ([verifiers](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/verifiers/README.md),
The verification proof and The facts proof). What a call makes is a message's body as it is:
written with `writeMessage`, it reads back in the message's `unchecked` part (Conversations,
Bodies).

- **What is made** (`makeVerificationProofFor`, `makeFactsProofFor`), for one profile, by its
  label, for the reader's folder id, from the first signature by the verifier key the caller names
  kept in the Profiles folder (`keptSignatures`), by its path. A facts proof shows up to eight facts,
  each a name and a value, and is made from the first whose facts list holds them all: a signature
  whose list is missing or lacks a fact asked is passed over. Its time is the device's clock's when
  proving first starts, unless the caller gives one. A run cut for time keeps it for its run on one
  thread (Proofs), so the proof is older by those 60 s and that run, well inside the ten minutes a
  reader takes.
- **Refused before the setup is fetched,** the mark untouched: a reader that is not a folder id; a
  time that is not whole milliseconds from 0 up, the clock's too, read just before proving; no
  signature by that key kept (`NoSignature`); for a facts proof, none kept with its facts list
  (`NoFactsList`), as one fetched from what the verifier holds has none, no list that holds every
  fact asked, or more than eight facts; and the Profiles folder, which has no profile id.
- **Made as a profile's proofs are:** the same threads rule, mark and time for the first proof, in
  the same turns, and in a browser in the same worker (Proofs), from the setup the caller gives, the verification setup or
  the facts setup, fetched once a call, once the signature is found.
- **Checked from one message, when a screen or a flow asks** (`checkMessageProofs`), never on every
  read: anyone could send proofs to burn the reader's device. Only in a conversation of exactly two
  members, and only a message the other member wrote, from that member's folder and the label its
  profile entry states, as the read gives them; otherwise nothing is checked. Each proof is checked
  by the standard's own check (`checkVerificationProofFor`, `checkFactsProof`) for the reader's
  folder id, on one thread, in its turn with every other run and check. A field that is not a proof
  object does not hold.
- **Held to the host's time,** by the app's own rule, following the format page's
  [Advice](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#advice): a proof's time is its maker's word, so a reader takes one no older than the
  host's time of its message less ten minutes, the standard's `oldest`, and no later than ten minutes
  after it, which the standard's check passes (`LEEWAY`, 600,000 ms).
- **What a check gives,** for each proof in the message, the verification proof first: that it
  holds, with the verifier key it is under, the name the reader knows that key's verifier by
  (`Trusted`, as in Proofs), the profile id it is from, its time and the facts it shows; or why not
  (`NotHeld`): not a conversation of two, not the other member's message, a folder that states no
  label, a version this app does not know (named, and not a yes), made for another reader, too old,
  too late, refused by the standard's check, or a key the reader does not trust (named). Another
  reader and too old are read from the proof's own `to` and `time`, only where they are of the right
  type, and only once the check has said no.

## Conversations

Two profiles write to each other: a conversation of two members, its items at one host, on the
standard's conversations package, unchanged (`startItem`, `messageItem`, `addItems`, `readItems`,
`openItem`, `viewConversation`, `knock`, `leaveKnocks`, `flagMembers`, `listKnocks`, `unlockKnock`,
`removeRequest`, `removeKnock`). No message carries files yet.

- **Every function takes an access key of the profile, never the seed or the main key:** its folder
  id, its id and the key, with the hosts the folder is read at (`Speaker`). What it may do is its
  rights, and what it opens is its note's knock secrets. So the app passes its own key, and an AI
  app's connector the key it was handed, through the same functions.
- **Start** (`startConversation`), with one other profile: at a host that profile's entry names, so
  its app does not have to follow a knock elsewhere; one both profiles name where there is one,
  since the other's app looks for the starter's profile entry where it reads the conversation. The
  start and the first message are made first and go in one request, then each member is knocked
  with one knock, left at every host its folder names, its own included, so every one of its
  devices finds it at any of them.
- **Start from a kept key** (`startHostFor`, then `finishStart`), for a caller that keeps a start
  before sending anything, as the connector does: the host chosen as Start chooses it, with nothing
  sent; then, on the kept key, what the host holds is read first, the start and the first message
  added where it holds neither, and both members knocked. It runs again on the same key as often as
  it takes, the start and the first message added once. Its pieces at the host are what those items
  cost by the host's rates, so a long first message is paid for in the same start; a piece goes in
  only when the host refuses an item for lack of credits. A knock its pieces could not pay for comes
  as `NeedsPieces`, so the caller adds pieces and runs it again.
- **Write** (`writeMessage`), into a conversation the profile is in. Then every other member's flag
  rises at every host its profile entry named at the last read. The writer's own does not, though
  the standard raises it (`flagMembers`): a host pings a folder on any flag, so the person would get
  a morning email for their own message, and their other devices see it when they read. Each item a key signs gets a later time than its last in this process:
  a message whose signed text already counts counts for nothing, so two with the same words must
  differ. A message whose answer was lost (`NotTaken`, not `known`) is remembered, signed as it was,
  in this process: the same body written again there by the same key sends that same item, which a
  host that took it answers as already there, with its number, at no charge. So a message tried
  again is in the conversation once and paid once, with no read first. It is forgotten once a host
  answers for it, once that key writes another body there, or once the profile's own read shows it
  with something after it: from then on the same words are a new message. At most 500 are
  remembered, the oldest going first, so the connector's memory stays bounded.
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
- **Knocks after a cursor** (`knocksAfter`): the profile's knocks listed after the cursor given, at
  every host its profile entry names, each given whole opened, as `readConversations` opens them:
  the conversations they lead to by their host and key (`Lead`), and the cursor for next time. A
  knock a host gives only by its flag, as one it gave whole before the cursor, is named by its id
  (`flagged`). Nothing is read at a conversation's host, and no host is held back: the caller
  chooses. What the connector's `check_messages` lists with.
- **A member's checks** (`memberChecks`, `inside/members.ts`): the checks a member holds, one for
  each verification proof in their folder that checks under a key of a verifier the caller trusts,
  its offers read with `readVerifier`, by verifier and kind (face, ID, strong), and the label their
  profile entry states; read at the hosts given and no other. A folder no host holds holds none.
  The connector shows no message from a member with none, and the screens are to use the same.
- **A knock that leads to nothing that counts** throws `CountsForNothing` when it is opened: no
  start, a start that does not count, or one that does not name two members. It never will, so a
  caller can pass it over for good, unlike a host that did not answer.
- **News** (`news`): which conversations have something new since the cursor the caller gives, by the
  profile's knock id for each, and the cursor for next time, one place a host. Each device keeps its
  own. It only lists, at the hosts given, and a host gives a knock whole once, then only its id and
  flag time, 89 bytes, so asking often is cheap. The person's own messages raise no flag of theirs
  (Write), so they are not news: another device of theirs finds them when it reads.
- **Unread here** (`unreadCounts`, `openedHere`, `inside/unread.ts`): the counts by profile of the
  conversations with news not yet opened on this device. One call lists each profile's news from
  the cursor this device kept, one profile after another, never two side by side, adds what is
  new, and gives the counts; opening a conversation here
  takes it off. A profile's first listing on a device counts nothing and only sets its cursor: news
  before it is not unread there. Starting a conversation knocks the starter's own folder too, so
  the caller takes it off once it is open. What it keeps is in What a device keeps.
- **Removing a knock** (`removeKnock`) is how a person blocks: its id is closed at every host the
  profile entry names, for good, so the conversation stops showing and no knock or flag under that id
  is taken there again.
- **The inside keeps nothing past the process:** the caller keeps each conversation it reads
  (`Conversation`, its host and key among it), the profile entries, its cursors and the hosts it
  follows.

**Bodies.** A message's body is the shapes format's
([Messages](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#messages)),
checked by the format's own `checkMessage`. Writing, a body that does not fit, holds a field the
format does not name, or holds nothing, is refused (`BodyRefused`, saying why) before anything is
read, sent or paid; a field set to undefined is left out. Reading, each field is checked on its own,
and a message gives four parts: `shown`, its text, place and listing, a listing only as where it is
(`{ folder, id }`, not read); `unchecked`, its connect and proofs exactly as sent, for the
functions that will check them, never for a screen; `handshake`, checked (Handshakes); and
`skipped`, the names of the rest, for a notice that a newer app may show more, never as the
writer's words. A check that throws skips its field, and the format refuses a handshake longer than
one can be before it decodes it, so one bad field never breaks a conversation.

**Handshakes.** A handshake is a profile's signed word that it deals with another
([The handshake](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#the-handshake)):
a review or a report of the giver carries it. Our index counts a review or a report only with
one. `giveHandshake` gives one to the other member of a
conversation, in a message, with text or without: signed by this profile's main key, behind the
person's unlock, for the other member's folder, as signed text of `{ v, folder, time, handshake }`,
which names no key: the main key's public key is the folder id. A main key that is not this
profile's is refused before anything is sent. The message itself is written by the access key in
use, which needs `write-conversations` on this profile's entry as last read (`NoRight` otherwise). A
handshake is about 23,000 characters, so its message takes more of the conversation's balance than
a line of text. Given again after its answer was lost, with the same text or none, it is the
handshake signed the first time, so the same message, written and paid once (Write).

- **Reading checks each one by itself,** as an index will
  ([What each index checks](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#what-each-index-checks)):
  it fits the format, so one signed by an access key, as before, does not hold; the folder in its
  text, its giver, is not this profile; where the conversation's start opens and names two members,
  its giver is the other one; it is for this profile's folder; and its signature checks with keys'
  `checkMain` under that folder id. Nothing else: not whose message carries it, not where it sits in
  the conversation, not whether its start counts, and nothing its giver did since. The main key
  never ends, so no access key ended, no new start and no folder deleted undoes it. Its date is the
  giver's word, and nothing checks it, as an index does not. A message gives it as `handshake`:
  `{ holds: true, handshake, time }`, its bytes as sent, or `{ holds: false, why }`. One this profile
  gave reads as `{ holds: false, why: "this profile gave it" }`. The format's Messages section asks
  an app to take one only in a message that counts, given by its writer; this app takes more, as an
  index will, since a handshake checks with nothing but itself.
- **In a message that is not shown:** a message whose writer's signature cannot be checked now, as
  its writer's folder is deleted or could not be read now, or that does not count for any other
  reason, stays out of the conversation's messages, and its handshake is still checked by itself.
  The conversation gives every handshake that holds, shown or not, by the number of its item, in
  the host's order (`handshakes`).
- **Where the start no longer counts** (`readHandshakes`): a conversation the caller holds, by its
  host and key, read whole at its host with no member's profile entry read, gives its members, as
  the first item that opens as a start names them, and every handshake that holds in any item that
  opens with its key. So a giver who started the conversation and then deleted the folder, or ended
  every key as of before the start, still gave it, read by a device that kept nothing: the case the
  main key was chosen for, someone who deals badly and then deletes the folder still reportable.
  Nothing of such a conversation is shown: `readConversation` refuses it as counting for nothing,
  and `readConversations` gives it as not opened. Reviews and reports read this way (Reviews and
  reports).
- **Not checked here:** whether the two profiles are in one market, which a review needs and a
  report does not (Reviews and reports).
- **The one to use** (`newestHandshake`): the last that holds in the conversation's order, in a
  message shown or not, for the review or report that will carry it; not by its own date, which is
  the giver's word. Null where none holds.

**Pieces.** Our host charges for both halves of a conversation: a knock with one piece, an item from
its conversation's balance, which pieces fill. The inside pays through the host's own client
(`host/client.ts`, as the checks take it): `spendInto` fills a balance, `knockPayment` puts a knock's
piece in its header, and `spentBy` says whether a knock spent it. The caller passes pieces in by
host, as a piece spends only where it was sold, and the lists change in place. A piece leaves its
list once a host took what it paid for, or refused it as a piece, spent before, not one it sold, or
not a piece at all, since no host will ever take it; then the next one goes. Any other way a step
ends, its piece stays. The credits part makes them, and `withStock` passes in its stock (Credits).

- A start needs one piece at the conversation's host, for its balance, and one for each knock,
  counted before anything is sent; short of them, `NeedsPieces` says how many more each host needs.
  At our host's prices one piece pays the start, the first message and about 34 short ones more.
- While the host refuses an item for its conversation's balance, one more of the pieces given at its
  host goes in and the item is sent again, the start's keeping those its knocks need; with none
  left, `NeedsPieces`.
- Once a piece went into a new conversation's balance, an error comes as `Unfinished`, with the
  conversation, so the caller can go on with it: read it, write the first message again if it is not
  there, knock a member again. A knock a host's pieces could not pay for is reported, not thrown.

Its limits:

- **Every host is taken to charge as ours does,** through its client: a knock's piece in its
  header, the balance filled at `/credits/spend`. It tells a knock's piece it will never take, and an
  item its conversation's balance cannot pay for, only in words, which the inside matches.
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
- **`writeMessage` and `giveHandshake` trust the conversation as last read:** a key ended since can
  still send what will not count.
- **A message tried again after the page was loaded again, or after the connector started again,
  is a new message:** the one whose answer was lost is remembered in memory only, so where the host
  took it, the second is written and paid beside it. So is one tried again from another device.
- **A conversation is read whole at each read,** and `readConversations` opens every knock.
- **Of knocks under one id, the first listed is the one opened:** with two hosts, a broken knock at
  one can hide a good one at the other.
- **A flag a host did not take is not raised again:** the write says which.
- **A piece spent into a new conversation whose start is then not taken,** its host gone quiet
  mid-start, stays in a balance nothing uses.
- **A piece sent to a host that did not answer stays in its list,** though the host may have spent
  it.
- **News lists at the hosts given:** a host the folder moved to is missed until the caller gives it.
- **News is asked for:** the app reads it when opened. The host's pushes go to the notify service,
  for morning emails alone (Morning emails): none wakes an app.
- **The fields this app knows are the format's at `SHAPES`:** a field added to the format later is
  skipped, and named, until the pin moves.
- **The read does not check a message's proofs:** they stay `unchecked`, and `checkMessageProofs`
  checks one message's when a screen or a flow asks (Proofs for one reader).
- **A handshake cannot be taken back:** nothing its giver does later undoes it. It lives only in its
  conversation, as nothing keeps it in a folder, so it is gone only if the conversation's host is.
- **A handshake for a profile id does not hold here:** the format takes one for a profile id the
  reader's folder shows by a verification proof, and the app reads only one for the folder, which is
  all `giveHandshake` gives; one for a profile id reads as not holding, saying why.
- **A conversation whose start does not count is not shown:** where the giver started it and then
  deleted the folder, or ended every key as of before the start, nothing in it is shown to a reader
  with no entry kept, as `readConversations` reads; its handshakes are still read
  (`readHandshakes`), and a review or a report takes them. Read with the entries kept
  (`readConversation`), a deleted folder's start counts.
- **A start, a write and a knock again send to every host the other member's entry names,** and a
  followed host is read: none is checked to lead to a public address, as the standard asks of a
  server, so the connector's reads all go through its guard (`connector/guard.ts`).

## Credits

A person's credits come in to their Profiles folder's balance at a host, from a check's gift (The
checks) or a pack they buy, and leave it only as pieces: bought with the Profiles folder's own key,
then spent into another folder's balance or a conversation's, which pay for writes there. A piece is
blinded (Privacy Pass), so the host that sold it cannot tell which buy it came from. The inside
does this through the host's own client (`host/client.ts`) and keeps nothing itself: the caller's
keeper holds one locked text (What a device keeps), and gives each change its turn.

- **What a host sells** (`forSaleAt`), from its own directory: what one credit buys, what a piece
  is worth, what each write costs per 1,000 bytes (an entry's, an item's, a file's), and its packs
  with their prices, none when it sells none, and then a pack asked for is `not_for_sale`. At our
  host a piece is 0.05 credits, twenty a credit, and 1,000 bytes of an entry 0.0036.
- **A pack** (`payForPack`) is bought only for the Profiles folder. The payment's id is kept with
  the keeper before Stripe's page is given back for the person to go to, and only in Stripe's form
  (`cs_test_…`, `cs_live_…`); one whose page is not https is taken back out. Coming back, or at the
  next start, `redeemPacks` redeems each payment kept, one a request. It leaves what is kept only once
  its host added credits for it, or said it was redeemed before, its page expired unpaid, or it made
  no such payment. Any other answer keeps it, one not yet paid among them: a request that failed, a
  host or Stripe failing, or a wrong answer is given as it is, never as 0 credits. So each pack adds
  once, whatever closed between.
- **The stock** (`refillStock`, `stockAt`): the pieces kept for each host. Its size is half of
  what the Profiles folder's balance and the stock hold together, from 20 pieces to 100 (`sizeFor`,
  `MIN_SIZE`, `MAX_SIZE`): 1 to 5 credits, so a lost device loses little, and the other half stays
  in the Profiles folder, which pays its own writes. A newcomer with the face check's 10 credits
  gets 99 pieces; anyone holding 10 credits or more, 100. Once it is down to half its size, the
  spend that ran it low makes it due a refill at a random time in the next hour (`refillDelay`); a
  refill before then buys nothing. A refill sets the size again from the balance, read just before,
  and buys back up to it, and what listings that wait need on top (below), in buys of 100 at most,
  our host's most, or as many as the balance pays for when that is fewer; when it pays for none,
  the stock stays due, and the next refill tries again. A refill that bought notes when, and the
  app's own spends that wait for it (a listing that waits, a top-up) wait a random time in the half
  hour after (`quietDelay`), so none sits beside the buy. A stock never bought is due at once, so
  the first is bought when the caller refills it after the first gift or pack lands. A buy is kept before it is sent: one whose answer never came, or a host that failed (5xx),
  is sent again, the same buy, and the host takes the credits once. A host that refuses it in its
  own words, a 4xx with its code (`not_paid` among them), took nothing; one that answers 200 with
  pieces that do not check, or none, gives the same buy the same answer: either way the buy is
  dropped. A 4xx with no code of the host's, as a gateway's 429 or an error page, says nothing of
  what the host did with a buy sent before, so the buy stays kept and is sent again. A buy's pieces go onto the
  shelf only while it is still under way there: a second answer to it, collected late, adds
  nothing, so a piece spent since is never put back. Only a started Profiles
  folder's key buys. Buying itself is one core (`buyPieces`, `inside/stock.ts`) on a shelf, where
  one buyer's pieces and buys under way are kept at one host: the stock is the device's shelf, and
  the connector keeps one for each shared profile in its row, bought with that profile's own key
  (`connector/README.md`, Paying).
- **Taking pieces** (`withStock`): a step gets the stock's pieces by host, as conversations take
  them (Pieces), and the reach to call with. A piece leaves the stock only once a host took what it
  paid for, or refused it as a piece, and only the pieces the step took leave what is kept by then.
  It never buys, so no buy sits beside a spend; a refill is a step of its own, never called within it.
- **Funding a folder** (`fundFolder`): pieces from the stock spent into a folder's balance, so many
  at each host, one a request, counted first: short of them, `NeedsPieces`, and nothing is spent.
  Never into the Profiles folder: credits come in there.
- **One total** (`creditsTotal`), what a screen shows as the person's credits, in millionths: the
  Profiles folder's balance at each of its hosts, the stock's pieces at what each is worth at its
  host, and the balance of each folder the list of started folders names, at each of its hosts. The
  profiles are read one after another, each with its own key, never two side by side (Writing
  rules). It leaves out what conversations hold, which is spent; pieces in an AI app's row at the
  connector, bought from that profile's balance; a buy under way; a pack not yet redeemed; and a
  closed profile, whose balance stays at its host but no key reads until its folder starts again. A
  host that does not answer leaves its part out, named in `notRead`, and the total is then at least
  what it says.
- **A listing that waits** (`writeListingOrWait`, `sendWaiting`, `dropWaiting`, `inside/waiting.ts`):
  before anything is sent, what funding the listing would take at each host is worked out from the
  host's rates: its entry, unless the profile's balance pays for it, and each new photo. Where the
  stock holds fewer pieces and the profile's balance does not pay for the whole write, nothing is
  sent: the listing, its photos with it, is kept on the device, locked (What a device keeps), and the
  answer is neither a refusal nor a failure but `{ waiting: { id, by } }`, the time it goes up by,
  within the hour. The stock is made due within the next half hour, and that refill buys what the
  listing needs on top of its size. `sendWaiting` writes each listing whose time came: a refill
  bought at each of its hosts since it began to wait, and the quiet after that buy over. One the
  stock is still short for after a refill (the Profiles folder held too little) stays, `short`, until
  a later refill; one that fails another way stays with why, tried again at the next call. Where the
  stock turns out short once the write is under way, before anything was taken or with only a photo
  left, it waits the same way. It goes only while the app is open with the seed held: the caller
  calls `sendWaiting` at each opening and at the time it gives as `next`.
- **Top-ups** (`topUpShared`, `inside/topups.ts`): a profile shared with an AI app spends only its
  own balance, so the app tops it up from the stock. One whose balance is below half a credit
  (`TOP_UP_FLOOR`) is brought back up to 1 credit (`TOP_UP_CEILING`), at most once a day each, so the
  most an AI spends without the person is about 1 credit a day for each profile shared with it. The
  profiles are those of every connection not ended, read from the Profiles folder, their balances
  one after another, the one topped up longest ago first; one a call, none within an hour of the last
  top-up or write of `proveDue`'s at that host (Trust, `inside/spacing.ts`), none in the quiet
  after a buy, and none that would run the stock down to half its size. When each was last topped up is kept on the device, in the credits part: a write to the
  Profiles folder would sit right beside the spend.
- **Starting a market profile** (`startMarketProfile`): its label and hosts checked first, its
  verification proofs made (Proofs), then the start tried (The folders), the proofs in its request.
  A host that takes it free, or from what the folder's balance holds, funds nothing. Only where a
  host refuses it for lack of credits is the folder funded there, from the stock, with the pieces
  the whole request costs at the host's rate for entries, its first profile entry and its proofs,
  rounded up, and started again with the same start. At our host a first profile entry alone, about
  0.095 credits, takes 2 pieces, 0.1 credits; each proof it carries adds to that. A second try funds
  nothing twice: a folder some host holds started is given back as it is; one not yet started starts
  from what the first try funded. A closed folder is `AlreadyStarted`: it is started again, not
  started. The paid start itself (`startPaid`) is the inside's alone: the screens start a profile
  with its proofs. A listing's write, a connection's, a review's or a report's, and a profile's
  verification proofs are funded by the same code (`writePaid`, `fundRefused`, `inside/funding.ts`;
  Listings, People, Reviews and reports, Proofs). A delete goes through it only where some host holds
  an entry at its path: removing what is not there sends nothing and pays nothing.
- **Balances,** in millionths of a credit: a folder's (`balanceOf`, The folders), the Profiles
  folder's or a market profile's; and a conversation's (`conversationBalance`), by its address,
  which anyone may read.
- **A host's address** is put in its one form, the standard's `normalizeOrigin`, by each of these
  functions: `https://Host.example/` and `https://host.example` are one stock.
- **One step at a time** (Writing rules): each runs whole before the next on the device, so two of a
  person's folders are never funded side by side. A step reads what is kept, does its work, then
  changes what is kept by then, in the keeper's turn, by what it added and took out: two pages open
  at once each keep what the other did.
- **An answer the inside cannot use** is `HostSaid` `bad_answer` only when the host gave it with
  200: a balance that is no whole number from zero up, a directory or a buy's pieces that do not
  check, a spend's `added` that is no whole number from zero up, a redeem's that is no whole number
  above 0, a payment's id not in Stripe's form or its page not https. An answer is read whole first,
  so one cut off on the way is a request that failed. A request that failed, a host's refusal and a
  host failing are given as they are, so the step can be tried again.

At each start the caller redeems the packs (`redeemPacks`), then refills each host's stock
(`refillStock`), which buys only when it is due, then sends the listings whose time came
(`sendWaiting`) and tops up one shared profile that is low (`topUpShared`); both wait out the quiet
after a buy, so neither spends beside it. Then it makes the proofs on the index's lists that are due
(`proveDue`, Trust), which wait out the same quiet. The screens do this once a page load, when the
seed is first held, and run the refill and the waiting listings again at the time `sendWaiting`
gives, and the proofs at the time `proveDue` gives, while the page is open and the seed still held
(`screens/flows/opening.ts`, `screens/flows/trust.ts`).

Photos are made smaller on the device before they are posted (`readyPhoto`, Listings): drawn
again with their long side at most 1,600 pixels, as a JPEG at quality 0.82. Sent as picked, a photo
of 2 MB costs 0.74 credits at our host's rate for files, 15 pieces, and a listing with five such
photos 3.7 credits, 75 pieces with its entry. Drawn again, twenty real photos came to 185 KB to
557 KB: fourteen from digital cameras 185 KB to 313 KB, six scans of film, whose grain is dearer to
draw, 308 KB to 557 KB. At 320 KB a photo costs about 0.12 credits, 3 pieces: five, about 0.6
credits.

**What credits buy** (`whatCreditsBuy`, `inside/buys.ts`): about how many listings, or how many
photos, an amount of credits pays for, at a host's own rates (`forSaleAt`), rounded down. Its two
sizes are its assumptions, there alone:

- a listing's entry, 2,000 bytes (`LISTING_BYTES`), its photos paid apart: a usual goods listing
  naming four photos is 1,546 bytes as the host prices it (test/buys.test.ts);
- a photo, 320 KB (`PHOTO_BYTES`): above every camera photo above, so most cost less.

At our host, 10 credits buy about 1,388 listings, or 84 photos. A host that prices entries or files
at nothing, or in no whole millionths, gives none (null): no honest line.

## Listings

A market profile posts listings: each an offer or a request, as its role's `listings` says, an entry
at `listing/<id>` in the profile's own folder holding what its market's shape asks
([What entries hold](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#what-entries-hold)). The shapes come with the
app at the commit in `SHAPES`: `standard.sh` writes their directory, labels, lists and markets into
`format/files.json`, and the inside reads them with the format's own `fromFiles`
(`inside/markets.ts`). Nothing is fetched while the app runs.

- **What to ask** (`listingFields`): a role's fields in order, as the format's `ask` gives them, each
  with its name and type, the format's own label, question, hint and choices, and `takes`, how an
  answer is written. `checkAnswer` says why one answer does not fit its field, in the format's
  words, for a form to say so as it is typed; how many answers there are, a role's rules and a
  photo's file are the whole listing's. `marketLabels` gives every `<market>/<role>` the directory
  names. The inside adds no words of its own.
- **Checking** (`listingWrong`): each answer of a field the market asks, with the format's
  `checkAnswer`, each answer of a list on its own, and every one that does not fit said at once; then,
  where each fits, the whole listing and the files its photos name with its `checkEntry`. The app and
  the connector both check with it.
- **Photos** (`readyPhoto`, `inside/photos.ts`): what a person picked, any picture the browser
  reads, made ready to send: drawn again, its long side at most 1,600 pixels, as a JPEG at quality
  0.82 (Credits), which drops everything the file held beside the picture, the place it was taken
  among it, and turns a WebP into a JPEG; then whatever the browser's own JPEG holds beside the
  picture is taken out (`withoutDetails`). It draws, so it runs in a browser only. Post makes each
  photo ready with it.
- **Writing** (`writeListing`): only in a started market profile. The listing's body and files are
  copied as the write is asked, each file's bytes into a buffer of their own, and the copy is what
  is checked and written: a change the caller makes to them after is not. The copy is checked
  (`listingWrong`) before anything is sent, and a file no photo names is refused; what is refused is
  `ListingRefused`, in the format's words. Then each file given is read (`photoWrong`,
  `inside/photo-details.ts`), since a listing is public: one that is not a JPEG or a PNG, whose bytes
  are not what its type says, or that carries more than its picture is `PhotoRefused`, in words of
  its own, naming what it carries, such as "Exif, with where it was taken". More than the picture is
  anything but what drawing it needs: in a JPEG, Exif, XMP, IPTC, a comment, any block but JFIF, an
  ICC colour profile and Adobe's colour mark, and bytes after its end; in a PNG, its text, its Exif,
  its time, any chunk but those of its pixels, colours, size and frames, and bytes after its end.
  `PhotoRefused` is a `ListingRefused`, and nothing is sent or paid. Files named again (`kept`) are
  not sent, so not read. Every listing write is checked so, the AI app's and one that waits
  included, so a screen that forgets `readyPhoto` cannot post where a photo was taken. The Profiles folder, People and a label the directory does
  not name are refused the same way. Then the entry is written with the app's key, its photos as
  files beside it (The folders, Write), paid from the folder's balance. Only where a host refuses for
  lack of credits is the folder funded there, from the stock, with the pieces what it refused costs at
  the host's rates, rounded up, and sent again: the entry alone when the entry is refused, a photo and
  those after it when a photo is, at most two funded tries a write. So a change to a listing whose
  photos the host holds funds its entry alone. It is the code that funds a market profile's start
  (Credits). A photo no host takes once the entry is written is `FileNotTaken` (The folders, Write):
  the listing is written, that photo is not, or not known to be. Whatever fails after that, funding
  included, is that same error with what failed as its `cause`, so it never hides that the listing is
  public. Its id is random (`newListingId`, 16 bytes as hex), made by the caller and kept before the
  first try, so a write tried again after its answer was lost is the same listing; on one host it
  pays once, its photos offered again at no charge (Limits).
- **Changing** a listing writes its id again; **removing** one writes a delete at its path
  (`removeListing`), free over a live entry at our host. Removing it again, or one never posted,
  sends nothing.
- **Written by an AI app** (`writeListingAs`, `removeListingAs`): the same copy, check and write,
  with the access key the person handed it (`writeEntriesAs`), paid from the folder's balance alone.
  Where a host refuses it for lack of credits, `NotTaken` stands (`refusedForCredits`): the connector
  funds nothing; the person funds the folder in the app (`fundFolder`), and the app tops it up once a
  day when it is low (Credits, Top-ups).
- **Reading** (`readListings`; `readListingsAt`, by folder id, for the connector): a profile's own
  listings from its folder, the newest first, each checked with `checkEntry` again. One that does
  not fit is given with why, never left out; a locked
  one does not fit, since a listing is public. A removed one is not given. A photo is read by its
  hash (`listingFile`), its bytes checked against it.
- **One profile at a time** (Writing rules): each write is a step of its own, run whole before the
  next.

Search and other people's listings are the index's (`services/index/README.md`, Its API), at
index.forest.foundation: the connector's tools ask it (Connecting an AI app). Not built yet in the
app: the real form and its wording, and its own search screens.

## People

People is each person's one profile in no market, label `people`
([People and connections](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#people-and-connections)). Two people who know
each other connect there: each asks the other in a message, then each app writes its own connection,
a public entry in its People folder that names the other. A connection counts when both hold one.
The code is `inside/people.ts`; `inside/connections.ts` is the AI apps'.

- **Starting** (`startPeople`): the People folder, started as a market profile is, its verification
  proofs in its start (Proofs), funded from the stock where its host asks (Credits). `peopleFolder`
  gives its folder id, which the other person types to ask.
- **Asking** (`askToConnect`): a message with `connect: true`, from the person's People profile to
  the other's, in a conversation of the two, the one the caller holds or a new one, paid from the
  stock ([Messages](https://github.com/foundationforest/shapes/blob/ec73e829b6d41ed3bf5371771813586ce9b9d399/format/README.md#messages)). It may carry `text`, and the person's name as a
  facts proof made on the device for the other's folder id (Proofs for one reader), where a signature
  kept in the Profiles folder holds name facts. With a face check alone it asks with no proof.
  Answering an ask is asking back.
- **Which facts are a name** is a setting beside each trusted verifier key (`Trusted`, `nameFacts`).
  The default, `trustedOf`, trusts our verifier's keys as its `GET /` reads them, each with those of
  our verifier's name facts it signs (`NAME_FACTS`: `full_name`, `first_name` and `last_name`; the
  face key signs none). The name sent is the first trusted key's, in the caller's order, that has a
  kept signature holding any of them: those it holds, in the setting's order.
- **Only between two People profiles,** never with oneself. Refused (`ConnectRefused`) before
  anything is read: one's own People folder, and what is no folder id. Then the other's profile
  entry is read at the hosts given, and must state the label `people`, before any proof is made. A
  write is refused too where the other's folder shows my own People profile id, by a verification
  proof that checks: an index refuses a connection whose subject is its writer.
- **Where two stand** (`connectionWith`): from the conversations of the People profile, as
  `readConversations` gives them, and from both People folders, read at the hosts given; it writes
  nothing. In a word, nobody asked, I asked, they asked, both asked, connected (mine written), or
  removed (by me, with no ask of mine since); with the asks that count, my connection as written,
  when I removed it, and whether the other's folder holds one about me: an entry under
  `connection/`, not deleted, that the format's `checkEntry` takes, naming my folder or my People
  profile id. Asks count only in conversations of exactly the two, both People profiles, every such
  conversation together, as both may start one at once: the other's newest, whenever it came; mine,
  only one newer than my last removal of this connection, by the host's time of the ask and the
  removal's own time (Removing).
- **Their name** (`theirName`) is checked when a screen asks for it, never on a read: the facts
  proof in their ask that holds, made for me under a trusted key, gives the facts that key's setting
  calls a name, with the verifier behind it. Without one, their words stand with no mark; a proof
  made for someone else holds for no one but them.
- **Writing** (`writeConnection`), in a call the screen makes with the seed in hand, and only once
  both have asked: an entry at `connection/<id>`, `<id>` the other's folder id in hex, so there is
  one for each other folder, writing again replaces it, and removing deletes the same path. Its body
  is the subject alone: the profile id the other's folder shows by a verification proof that checks
  under a trusted key, or else their folder; so once they show a profile id, the next write names
  them by it. Checked with the format's `checkEntry` before it is sent, then paid as a listing is
  (`writePaid`): tried first, funded only where a host refuses it for lack of credits. Where the two
  stand is read again in the write's own turn, then the write is decided and sent there, so a removal
  made while the subject was looked up stands. A connection every host holds already, as it is, is
  not sent again, so a write tried again after a lost answer pays once, while its subject stays the
  same (Limits).
- **Removing** (`removeConnection`): a delete at its path, paid the same way, and sent only where a
  connection is there: removing it again, or one never written, sends nothing and pays nothing. It
  is dated by the later of the device's clock and the newest ask between the two in the
  conversations given, and one, so no ask the device had read counts again after it, however slow
  its clock. The other is told nothing.

Not built yet: private names for contacts, showing trust numbers, a link or QR code to share a
People profile, the connector's tools for it, and connecting from a market conversation.

## Reviews and reports

After a deal, each side reviews the other: a public entry in the writer's own market profile, so the
profile it is about cannot erase it. A report says "this profile is fake or a scam", from any
profile, People too. Both are written from a conversation of two, about its other member, and both
carry the handshake that member gave
([What entries hold](https://github.com/foundationforest/shapes/blob/6ba98dee14dd4dbf0562838bcb11ddf834eac859/format/README.md#what-entries-hold),
[The handshake](https://github.com/foundationforest/shapes/blob/6ba98dee14dd4dbf0562838bcb11ddf834eac859/format/README.md#the-handshake)). Our index counts
neither without one, so none is written without one (`inside/feedback.ts`).

- **Where:** a review at `review/<id>` in the writer's market profile, a report at `report/<id>` in
  the profile that holds the conversation, market or People. `<id>` is the other member's folder id,
  its 32 bytes as hex (`feedbackId`), so there is one review and one report for each other folder:
  writing again replaces it, and removing deletes the same path.
- **About whom** (`inside/subject.ts`): the other member of the conversation as read now, never
  members the caller passes: a conversation whose key reads one with other members than the ones
  given is refused. They are named by the profile id their folder shows through a verification
  proof under a verifier key the person trusts (Proofs), the first such key in the person's list
  whose proof checks; or else by their folder, also where no proof can be read there: no host asked
  holds the folder started, as it is deleted, or none answers, or some do not and none that answers
  shows a proof. The index carries a folder to its profile id by its own link, which it keeps after
  the folder is deleted, so one about the folder still reaches them; the app never reads a profile
  id from the index. Their folder is read now at this profile's hosts and the conversation's.
- **The handshake it carries:** the last one, in the conversation's order, that holds from the other
  member, in the conversation read now as `readHandshakes` reads it (Handshakes), in a message shown
  or not, whether the start still counts or not. With none, nothing is written, and
  `FeedbackRefused` says it would not count; where the conversation cannot be read now, the read's
  own error says why, and nothing is sent. A giver who has since deleted the folder still gave it,
  and a report about them is written about the folder (About whom).
- **A review's market:** a review needs both profiles in one market, so it needs their label: as
  their folder states it now, or else as the profile entry the device kept for them states it, where
  that entry is their folder's, signed by its main key. A folder's label is the one its main key was
  made from, so one stated before is the folder's still. Where neither states one, a deleted folder
  read by a device that kept nothing, the review is refused, and a report is still written.
- **What it holds** (`writeReview`, `writeReport`): a review a score, "1" to "10" with at most one
  decimal, as the format writes it, words if any, and the deal's listing if any, in the writer's
  folder or the subject's; a report words if any. Words are at most 500 characters, counted as the
  format counts a title's; the format sets no limit of its own.
- **Refused with nothing written** (`FeedbackRefused`, saying why). What the caller gave, its score,
  words and listing, is copied first, so what is checked is what is written. Before anything is
  read: a review with no score; what the format's `checkEntry` refuses with this profile's own
  folder standing in for the subject, in its words: a review outside a market profile, a label the
  shapes do not hold, a score or a listing that does not fit; and words too long. Then, from the
  conversation read now: one that is not of two this profile is in, or not between the members
  given; a listing in a third folder; the person's own profile as the subject, by folder (theirs for
  any label the shapes name) or by profile id (theirs for that label); no handshake that holds; and,
  for a review, a subject whose label is not known (A review's market), whose market differs, or
  whose label is not a role the shapes hold in it. Last, the whole body is checked with `checkEntry`, which checks the
  handshake as far as needs no key, and, where the subject is a folder, that its giver is that
  folder.
- **Paid as a listing is** (Listings, `writePaid`): from the folder's balance, funded from the stock
  only where the host refuses it for lack of credits. Its path is fixed by the other folder, so a
  write tried again after its answer was lost is the same entry, and pays once.
- **Removing** (`removeFeedback`) writes a delete at its path, free over a live entry at our host,
  and only where the folder holds one there (`writePaid`): removing what is not there sends nothing.
  Never in the Profiles folder.
- **Reading** (`readFeedback`): a profile's own reviews and reports from its folder, the newest
  first, each checked with `checkEntry` again: one that does not fit is given with why, never left
  out, and a locked one does not fit, since both are public. A removed one is not given.

Reviews about a profile, which are in other people's folders and come with the index, are read
from it with a profile's numbers, its rating among them, one profile at a time (Trust, What an
index says of one profile); the connector's tools read them the same way (Connecting an AI app).
They write none, by design: what a person says about another, they say themselves.

Not built yet: reading the reports about a profile, which the index counts and does not list; the
screens, so a review or a report is written on the test page only.

## Trust

An index reads the folders at the hosts it lists and signs two lists with its index key: the reports
list, one number for each profile id it lists, and the trust list, three
([indexes](https://github.com/foundationforest/standards/blob/116bc004ebf00fb79d2f2e7a6ba37c439a260afa/indexes/README.md)).
The person's device proves from them: People shows a reports proof, made from the reports list, and
each market profile a trust proof, made from the trust list, which shows there the numbers the list
holds for People. Our index puts a person on its trust list once People shows a fresh reports
proof, and shows a profile's trust (`GET /v1/profiles/<id>`) once the numbers it publishes include
the person and that profile holds its proof. The app makes and renews
them by itself (`proveDue`, `inside/index-proofs.ts`); what the index serves is read by
`inside/index-lists.ts`.

- **Where each is kept:** plain, in its folder, at `proof/reports/<index key>` in People and
  `proof/trust/<index key>` in each market profile, its body the standard's, carrying its list's
  signing. It counts for the days that signing names, 30 at our index, from the signing's time, not
  from when it was made.
- **Verification proofs come with it.** Our index counts a folder only beside a verification proof
  under a verifier key it lists. A start carries them (Proofs), so a folder counts from its start;
  the write that keeps an index proof keeps any the folder still lacks, made as Proofs makes them.
  Proofs a start owes are due on their own (below), so the next call brings them.
- **Due**, as each call finds it, only while the Profiles folder keeps a verifier's signature:

  | Folder | Due |
  |---|---|
  | Any started folder | Owed: no verification proof, under its own profile id, for a verifier key the person holds a signature of. People's go with its first reports proof where that is due |
  | People | Not started, or with no reports proof under the index key, once the index has signed a reports list; or with under half its days left and a newer reports list signed |
  | A market profile | No trust proof while People's reports proof counts, unless this page knows the index's latest trust list to lack the person: taken in without finding them, or signed before People's first reports proof; or with under half its days left and a newer trust list signed |

- **A newer signing of the same list renews a proof with no new proof:** where the root is the same,
  and for a reports list the labels too, the entry is written again with the newer signing in place
  of the old, read alone by the standard's `readSigning`, the list's lines not hashed. Otherwise the
  list is taken in whole, by the standard's `readList`, and the proof made again.
- **Proving asks the index nothing about the person.** Each call reads its `GET /`, which says when
  it last signed each list, the same for everyone. Whether the trust list holds the person is learned by
  taking it in: asking for the person's own profiles would show the index which are one person's. A
  list taken in without the person is not taken in again by that page until the index signs another,
  and the market profile waits on the index till then. Nor is one signed before People's first
  reports proof, which cannot hold the person: after that write the next call comes 2 minutes on
  (`SIGNED_WITHIN`), since our index reads its hosts 30 s after its last read ends and signs after
  counting, about a minute after a write. A new signing time means a changed list, or the same one
  signed again for its renewal: our index signs again only then. So the page compares times, and
  needs no count of lines from `GET /`.
- **A list is fetched and taken in only for a proof about to be made,** in the prover's worker, off
  the page's thread (Proofs), with the same turns, threads and 60 s for the first proof; the time
  taking it in takes is not counted in the 60 s.
- **One folder a call:** owed proofs first, then People, then a market profile with no proof, then
  the one ending soonest. Paid as every write with the app's key (`writePaid`, Credits). A write
  goes only where every host of its folder is open (`inside/spacing.ts`):
  - **What repeats,** a proof renewed or made again for a newer list, goes to no host within an
    hour of the app's last top-up or `proveDue` write there (`openAt`).
  - **A folder's first proof on a list, and the proofs its start owed,** wait for no hour, so
    several due go one after another, one a call, a minute apart as the screens call. At that
    moment the hour would hide little: the start they follow is already a public write, minutes
    from People's, and the trust list gaining the person is public too.
  - **None goes in the quiet after a buy** (`quietAt`), firsts included: where several newcomers
    buy within the same half hour, the quiet keeps People's first write from showing which buy paid
    for it, which is when hiding starts to matter. It costs a newcomer up to half an hour, once.
- **People is started here** where it is not, when its first reports proof is made, funded as
  `startPeople` funds it, and listed in the Profiles folder. It starts bare (`startPaid`): the call
  holds the proofs' turn, which a start with its proofs takes, and its verification proofs go in the
  same call's write, beside its reports proof. A People folder the person closed is left closed,
  and then nothing is due.
- **What a call gives back** (`ProvedDue`): the folder it wrote, its proof made or renewed, or its
  owed proofs; each profile's state, by label (`TrustState`): no proof yet, waiting (People's proof
  counts, the trust list does not hold the person yet), fresh until a time, or outdated (its days
  ran out); and when to call again: when a due folder's hosts open, 2 minutes after People's first
  reports proof, when a proof's end nears, or in 10 minutes while one waits on the index
  (`ASK_AGAIN`).

The screens call it once the seed is held, the first time a page load holds it, after the top-up,
then at the time each call gives, at least a minute and at most a day on, and a minute after the
person starts a profile, whose first proofs are then due, while the page is open and the seed still
held; a call that comes while the seed is not held is made at the next hold
(`screens/flows/trust.ts`). They keep each profile's state in memory (`trustStates`), shown by no
screen yet. The index is a setting: ours,
`https://index.forest.foundation`, unless `VITE_INDEX_URL` names another at build time, whose origin
must then join vercel.json's connect-src.

**What an index says of one profile** is read by `inside/index-profile.ts`, at the index the caller
names, through its reach, one profile id or one listing a call:

- **`profileAt`**: a profile's numbers by its profile id, as the index shows them: whether it counts
  there, its confidence, trust, voice, tag and rating, and for People its connected voices, reports
  and Judgment; null where the index holds no proof that gives it. The folders that show it are left
  out.
- **`reviewsAbout`**: one page of the reviews about a profile id, newest first, each writer's newest,
  with how many reports about it count; **`reviewsNaming`**: one page of those that name a listing.
  Each review gives its writer's and its subject's profile ids, its time, score, words and listing,
  and whether it counts, with why not; its subject, giver and path, which name folders, are left
  out. A page goes on from the cursor the one before gave.
- **Checked** (`inside/index-answers.ts`, which the connector's tools use too): each id for its form
  before it goes in an address, and each answer against what was asked. One that names another
  profile or listing, holds a number out of its range or more than 100 reviews, or is no answer, is
  refused (`IndexNotAnswered`); a cursor the index refuses, in its words (`IndexRefused`). Both are
  in `inside/index-errors.ts`, apart from the lists' code, so the connector, which reads profiles
  with these, loads none of it.
- **One rule for the caller: the app never asks an index about more than one of the person's own
  profiles by itself.** A person who opens one profile's page is one ask. So no call takes a list of
  profile ids, and Home shows no ratings. An index that keeps what it is asked would see which
  profile ids one address asks about together, which is why the trust list is taken in whole.

Not built yet: a screen that shows a profile's state or its trust number; the two screens these
reads are for, the page of the person someone is talking with and a profile's own page; and
checking another person's proofs on the index's lists.

## Connecting an AI app

An AI app, such as Claude or ChatGPT, acts in a person's profiles through the connector
(`connector/README.md`), with an access key of each profile the person picked. The inside's side is
`inside/connections.ts`:

- **`askConnector`** reads from a request only the connector it names, and asks it, `GET /request`,
  only where that connector is in the caller's list: what the request holds, the AI app's name,
  where the browser goes back to, and until when. What the person sees is that answer. A connector
  not in the list is never asked (`UntrustedConnector`); a request it did not sign, or that made its
  connection already, is refused (`RequestRefused`), and one past its time too (`RequestExpired`).
- **`connect`** takes the request, the connectors the caller trusts, and the profiles picked from
  the list of started folders. Before reading or writing anything it refuses no profile, more than
  32, a label twice, profiles that would not fit one row, and a request its connector does not
  answer for, asked again. Then, every host the Profiles folder names having answered, it hands each
  profile a key chosen from its newest profile entry across every host its folder names, each
  having answered, as a step that writes one reads it: the spare, already listed, with no write at
  that profile's hosts; where the spare is handed out already, the next one, listed first, one
  profile at a time. A host that does not answer stops it, so an ended key, or a closed folder's, is
  never handed. Before any key leaves the device, it writes the connection into the Profiles folder,
  locked, at `connection/<id>`: the connector, the AI app's name, the row's id and secret, each
  profile's label, hosts and key id, and when. Then it locks the row and hands it to the connector,
  and gives where the browser goes back to, the address the connector answered before. Where
  morning emails are on, the row also carries each profile's push address and its notify service,
  so the connector clears its news once its tools read it (Morning emails). The
  Profiles folder is never shared.
- **`listConnections`**: any device holding the seed lists them, and the hosts that did not answer,
  one of which could hold a record the others lack. A record shows whether a change to its profiles
  is not finished (`changing`) and the profiles taken off whose keys are not ended yet (`ending`).
- **`shareProfiles`** sets which profiles a connection shares, as a whole list, so the AI app gets a
  profile added at its next call, with no connecting again. Before reading or writing anything it
  refuses more than 32 profiles, a label twice, the Profiles folder, and profiles that would not fit
  one row; no profile at all ends the connection (`endConnection`). A connection being ended is not
  changed (`BeingEnded`). Every host the Profiles folder names must answer, and every host of each
  profile in the list. A profile it shares already keeps its key, read
  again from its newest profile entry; one added gets a key as `connect` hands one; one whose key
  ended since, as when its folder was closed and started again, gets a new one. Each profile's push
  address is read again, where morning emails are on. The same profiles with the same keys, and
  nothing under way, write nothing. Otherwise:
  1. it writes the record, marked as changing and naming the keys taken off;
  2. it sends the whole list to the connector, locked as the row is, `POST /share`, showing the
     row's secret; the connector replaces the row's profiles in the row's turn, keeping what the row
     keeps for the profiles that stay;
  3. it ends each key taken off (`endHandedKey`), whatever the connector answered;
  4. it writes the record plain.

  A change cut midway stays marked, and calling again finishes it, with the same keys: no key is
  handed twice, and none stays handed that no record names. Once the record is marked, nothing is
  thrown: the answer says what the connector said, each key taken off, and whether the change is
  finished. Until the connector takes the list, the AI app keeps the old one, but a profile taken
  off has lost its key already (`connector/README.md`, How it works).
- **`endConnection`** marks the record as ended, tells the connector to delete the row, showing it
  the row's secret, then ends each key, one after another (`endHandedKey`), at the hosts the record
  holds, so ending does not depend on the list of started folders. It removes the record only once
  the connector said the row is gone and every key is ended; until then the record stays, marked,
  and ending is finished later. A connector that does not answer stops no key from ending. The keys
  of a change not finished end with the rest. Once the
  record is marked, a host that goes quiet throws nothing: the answer says what was done, the
  connector's row and each key, and where only removing the record failed, that it was not removed
  and why (`removed: false`, `notRemoved`); ending again finishes it. Where no
  record has the id, it says which hosts did not answer (`NotAnswered`) when one could hold it.

A record is padded to a multiple of 4,096 bytes, as the list of started folders is, so its size
does not say how many profiles it shares; the row the connector keeps is padded the same way. The
id in its path is random and not the row's, but a host still sees when a record is written, and
what is read and written beside it (`connector/README.md`, What a host can see). The bare connect
page is in The test page; the app's own Connect screen is in The screens.

With the key it was handed, the AI app finds what the person looks for, reads what the index and
other people say of the profile behind a listing, posts what they offer, and writes first to that
profile; then it reads and answers the messages. Fifteen tools, one for each thing done, so an AI
app's own switch for each tool limits it: `list_my_profiles`; `list_markets`, `search_listings`,
`read_listing`, `find_places`, `read_profile` and `read_reviews`, which ask the index (`INDEX_URL`,
ours by default), each answer checked against what was asked; `my_listings`, `post_listing`,
`change_listing` and `remove_listing`, in a shared market profile's own folder, on the listings code
above; `start_conversation`; and `check_messages`, `read_conversation` and `send_message`. It names
a profile by its label and a conversation by a short name: the connector never gives out the folder
ids, hosts or keys it holds, though text that people wrote can hold anything. What the index
publishes, other people's listings with their folder ids and photo links, it gives as the index
gives it. Only conversations of two, and no message from a member with no check (`memberChecks`),
except the profile's own, which always show; each says whether the profile holds the other member's
handshake. No tool gives a handshake or writes a review or a report: the person gives a handshake on
the Messages screen, and writes a review or a report on the test page till the screens have it
(Reviews and reports). What it writes is paid from that profile's own credits, never the
connector's, which has none (`connector/README.md`, Its tools); the app tops each shared profile up
to 1 credit when it is low, once a day (Credits, Top-ups).

## Morning emails

A person who turns them on gets at most one email a morning, in their own time zone, saying only
that there is news in their Forest. A notify service sends it (services' `notify/README.md`): ours,
https://notify.forest.foundation, unless the app's build names another (The screens). It learns
of news from the host, which pings it when a folder has some (services' `host/README.md`, Pushes).
The inside's side is `inside/emails.ts`, on the service's API in `inside/notify.ts`:

- **Turning on** (`turnOnEmails`) makes a secret, 32 random bytes, and keeps it in the Profiles
  folder with the service and the email. Then it asks the service for the email, `POST /v1/emails`,
  with the device's time zone and language and the secret's SHA-256, all the service keeps of it,
  and gives each started folder a push address. The service sends one message with a link, and
  nothing more until its button is pressed. It sends an email one link a day at most, so turning on
  again the day it was turned off says no link went (`NotAsked`), the entry kept, as off. Once the
  service says it waits for the link, nothing is thrown: a host gone quiet while the push addresses
  are given comes back as each profile that got none, with why (`given.failed`), never as nothing
  written.
- **A push address a profile:** `POST /v1/addresses` makes one, and it is registered at each of the
  folder's hosts with the host client's `registerPush`, signed by the app's own access key of the
  folder's present life. The host then pings it when a knock for that folder is taken or a flag on
  one of its knocks rises. One a profile, never one for several: one endpoint for several folders
  tells a host they belong together. A profile started later gets one as it starts
  (`givePushAddresses`), and one that lacks it gets it when Email opens. New addresses are
  kept in the entry after they are registered. Where every host refused that write, they are
  deleted at the service, as no entry will name them; where its answer was lost, they stay, since
  a host may hold the entry that names them, and the profile keeps its email (Limits). A closed
  folder's is deleted at the service (`emailsClosed`): the host dropped it with the profile entry
  that closed the folder, as it keeps those of keys still listed alone.
- **Seen:** once the app reads a profile's messages, it clears that profile's news at the service,
  `POST /v1/seen` with its push address. The connector does the same once its tools have read all
  that came in (`connector/README.md`, What it has seen). So news the app read, or the connector
  read all it shows of, brings no morning email; Limits has where one comes all the same. The
  person's own message is no news to them: it raises no flag of theirs (Write).
- **Turning off** (`turnOffEmails`): `DELETE /v1/emails`, which removes the email and its push
  addresses at the service; then each push address removed at each host it was registered at; then
  the entry deleted from the Profiles folder. The entry stays while the service does not answer,
  since its secret is the only way to remove the email there.
- **Where they stand** (`emailsState`), for the screens: off, where nothing is kept or the service
  holds no such secret (stopped by its link, or never asked); waiting for the link; or on. The
  service is asked only when You or Email opens with the seed held, at a turn on or off, when a
  profile gets its push address, and at a seen.

They are kept in the Profiles folder, one locked entry at `emails`, as the list of started folders
is, so a new device finds them with the seed and no device keeps them:

```
{ "addresses": [ { "address": "<push address>", "hosts": ["<each host it is registered at>"],
                   "label": "<its label>" }, … ],
  "email": "<the email>", "pad": "<spaces>", "secret": "<the secret, base64url>",
  "service": "<the notify service's origin>" }
```

Sorted by label, and padded to a multiple of 4,096 bytes, so its size does not say how many
profiles there are. A change is written only once every host the Profiles folder names answered its
read; fields this app does not know are refused (`UnknownEmails`), as the list's are.

What each side learns: the service, the email, its time zone and language, and a push address for
each profile, never a folder id; the host, each folder's push endpoint, never the email (the tests
read every request). Whoever runs both can still join them (Limits).

**The waitlist** for free face checks is at the same service (`joinWaitlist`, `inside/notify.ts`):
`POST /v1/waitlist` with the email, and nothing else. What each answer means for a screen:

- `true`, the service's 202: asked. It answers 202 before it does anything, whatever the email, so
  it never says the email is on the list (Limits).
- `false`, its 404: there is no waitlist, so the offer is not shown.
- `NotifySaid` `bad_request`: not an email. `NotAnswered`: try again.

The device keeps only that it asked, never the email (What a device keeps).

## What a device keeps

The inside keeps nothing of its own but two facts in the clear (below): what a caller of the checks' single steps keeps between them,
and after a finish, is in The checks, and the checks' state and continue keep one locked text
through the caller's keeper (below). An AI app's connections are kept in the Profiles folder, morning emails too, and two
people's in each one's People folder, not on a device; the screens hold what they read of morning
emails in memory, for the page's life, and remember only whether they are on (The screens); what the connector keeps for an AI app's, the conversations with
news its AI app has not read, where it has read up to, and each profile's pieces, is in its row,
locked (`connector/README.md`, What it has seen). The test page and the
connect page keep each passkey used on them, its id and its kind, neither secret: asking names
those, making excludes them, and a manager that gives no handle back still has a kind. A passkey
made whose secret did not come back is kept with the kind it was made with; one that answers with
no secret is forgotten. A list kept before passkeys had kinds, of bare ids, is left out.

What a finished check gives back is kept locked (`inside/finished.ts`): the signatures, each with
its facts list, and the gift's ticket, as JSON, locked with the standard's `lockWith` under a key
HKDF makes from the seed alone with the app's text `forest-app/finished-check`, in base64url. A
facts list holds the face's numbers, and every signature the person's number at the verifier. Any
device holding the seed opens it (`openFinished`); another seed, or a changed text, gives
`NotOpened`. The face check and the ID check use the same two. A check under way is locked the
same way under a text of its own, `forest-app/check-under-way` (`lockUnderWay`, `openUnderWay`),
so neither opens as the other.

What the checks keep for the screens is one locked text (`inside/check-kept.ts`), with the same
lock under the app's text `forest-app/checks`, and nothing else; once nothing is left, no text:

| Kept | From | Removed |
|---|---|---|
| A face check under way, `{ sessionId, salt }`, and its page | Before its page is given | When its answer is kept, or it is refused, or dropped |
| The last face check's refusal, its code | The refusal | When another face check opens, or it is dropped |
| An ID check's payment, `{ payment, salt }`, the way and country it opens on, the tries it has left, and its last refusal | Before Stripe's page is given | When a check on it gives its signatures, or it is dropped |
| The ID check open on it, its `sessionId`, and its page | When it opens | When it gives its signatures, or is refused |
| What a finish gave back: the signatures with their facts lists, and the gift's ticket | The finish, the moment it arrives; or the face signature the verifier holds, with no list | Each signature once kept in the Profiles folder; the ticket once redeemed, or refused by its host |
| What the last check's gift came to (The checks, The state) | Its finish, then its redeem | When another check opens |

The screens keep it in local storage under a name made from the seed with the app's text
`forest-app/checks-name`, so a main passkey and its backup share it, each call in its turn under
`navigator.locks`, or in the page's own queue where there are none. Beside it the screens remember,
in the clear, where each check stood when last read (Remembered, `screens/session.ts`): whether a
face check is under way, and the ID check's step, so a screen draws before the passkey is asked
again. Nothing in the browser's storage holds the session, the payment or a signature in the clear
(the browser test reads it).

What the credits part keeps is one locked text too (`inside/credits.ts`), with the same lock
(`inside/device.ts`) under the app's text `forest-app/credits`: at each host, the stock's pieces,
its size, when it is due a refill, the buys under way, the payments not yet redeemed, what each
listing that waits needs, when the last refill bought and when the app's own spends may follow it,
when each shared profile was last topped up, and when the last proof on the index's lists was
written there, as JSON. A piece
spends like money and a payment's id redeems a pack, so none is kept in the clear; another seed, or a
changed text, gives `NotOpened`. The caller's keeper gives each change its turn (`Keeper`): the test
page keeps it in local storage under a name made from the seed, so a main passkey and its backup
share it, each change under `navigator.locks`, so its tabs take turns, or in the page's own queue
(`takingTurns`) where there are none.

| Kept | From | Removed |
|---|---|---|
| The stock's pieces | When a buy's pieces arrive | Each, once a host took what it paid for, or refused it as a piece |
| The stock's size | Each refill that buys, from the Profiles folder's balance | Never |
| When the stock is due a refill | The spend that ran it down to half its size, or a listing that waits | A refill that leaves it above half its size, with what waits |
| What each listing that waits needs, in pieces | When it begins to wait | When it is written, or dropped |
| When the last refill bought, and when the app's own spends may follow | A refill that buys | The next refill that buys |
| When each shared profile was last topped up | Its top-up | The next top-up at that host, once it is a day old |
| When the last proof on the index's lists was written | Its write | The next such write at that host |
| Each buy under way: what finishes its pieces | Before it is sent | When its pieces arrive, or the host refused it, or answered it with pieces that do not check |
| A pack's payment id | Before Stripe's page is given | Once its host added credits for it, or said it was redeemed before, its page expired unpaid, or it made no such payment; or at once, when the page given is not https |

A listing that waits is kept in one locked text of its own (`inside/waiting.ts`), with the same lock
under the app's text `forest-app/waiting`: its label, hosts and body, the files it keeps and its new
photos' bytes, when it began to wait, the time it goes up by, what it needs at each host, and why its
last try failed, where one did; once none waits, a text holding none. The screens keep it in
IndexedDB, as its photos can come to more than local storage takes, under a name made from the seed
with the app's text `forest-app/waiting-name`, each change under `navigator.locks`, or in the page's
own queue where there are none (`screens/flows/waits.ts`).

| Kept | From | Removed |
|---|---|---|
| A listing that waits, with its photos | Before the answer that it waits | When it is written, or dropped (`dropWaiting`) |

What is unread here (Conversations) is one locked text too (`inside/unread.ts`), with the same lock
under the app's text `forest-app/unread`, in a keeper the caller passes in, each change in its turn:
for each profile, by its folder id, the cursor its knocks were last listed at here, and a hash of
each conversation with news not opened here, 16 bytes of HMAC-SHA256 of its knock id under a key
HKDF makes from the seed with the app's text `forest-app/unread-hash`. Never the knock id: a flag is
not signed, so a knock id with the folder's id, which is public, lets anyone raise that flag and
make the conversation news again. A hash raises nothing and opens nothing, and only the seed makes
another to match it.

| Kept | From | Removed |
|---|---|---|
| A profile's cursor | Its first listing on this device, moved on by each | Never |
| Each conversation with news not opened here, as its hash | The listing that finds its news | When it is opened here (`openedHere`) |

Two facts are kept in the clear, in the browser's local storage unless the caller gives another
shelf. Neither is a secret or the email:

| Kept | At | From | Removed |
|---|---|---|---|
| The appearance picked, `night` or `paper` (`readAppearance`, `keepAppearance`, `inside/appearance.ts`), set on the page before its first paint by `test-page/public/appearance.js` | `forest-app/appearance` | When it is picked under You | When the device's own is picked; anything else read there is the device's own |
| That this device asked to join the waitlist (`askedToJoin`, `keepAskedToJoin`, `inside/waitlist.ts`) | `forest-app/waitlist` | Once `joinWaitlist` answers true | Never |

The screens keep one thing more, in the browser's session storage, and nothing else there: the
notice's last words (The screens, The notice), at `forest-app/notice`, so a reload shows them at once
and does not push the screen down late. Kept when the index gives them, removed when it gives none,
and gone with the browser's session. They are the index's, public, and say nothing of the person.

The test page's first run keeps, in the browser's local storage, what must survive the trip to the
check's page (`test-page/kept.ts`), and nothing else:

| Kept | From | Removed |
|---|---|---|
| The check under way, `{ sessionId, salt }` | Before its page opens | When the run ends |
| What the check gave back, locked: the signature with its facts list, and the gift's ticket until it is redeemed | The finish, the moment it arrives; or the face signature the verifier holds, with no list | When the run ends |
| The run's passkey, its id and kind | With the check, or the signature fetched | When the run ends |

The run ends when the signature is kept in the Profiles folder, or when the person forgets it. The
check stays to the end: asked again within the hour after it first signed, the verifier gives the
same signature and the same ticket. Once the check is finished, nothing in the browser's storage
holds the face's numbers, the person's number at the verifier, the signature or the ticket in the
clear (the browser test reads it).

The test page's ID check keeps its own, under keys of its own (`test-page/id-kept.ts`):

| Kept | From | Removed |
|---|---|---|
| The step to take next | Before Stripe's page opens | When the ID check ends |
| The check under way, locked: the payment, `{ payment, salt }`, the way and the country picked, the tries it has left and the strong ones used, by country; once a check opens, its `sessionId` and its page | Before Stripe's page opens | When its finish is kept, or the ID check ends |
| What the check gave back, locked: the signatures with their facts lists until they are kept, and the gift's ticket until it is redeemed | The finish, the moment it arrives; or the signatures the verifier holds, with no lists | When the ID check ends |
| The ID check's passkey, its id and kind | With the payment | When the ID check ends |

The ID check ends when its signatures are kept in the Profiles folder and its gift is redeemed, when
Cancel cancels its payment or finds nothing more to get from it, or when the person forgets it.
Nothing in the browser's storage holds any of it in the clear but the step to take next, and its
passkey's id and kind, which the page's list of passkeys holds anyway: not the payment, the way or
the country, the session, the person's number, a signature, a fact or the ticket (the browser test
reads it).

While a run on several threads is under way, the caller keeps the inside's mark (Proofs), one bit:
set while it runs, cleared when it ends or the page is hidden, and set for good when its first proof
does not come in its time. Found set, the device proves on one thread from then on. It says nothing about the person. The test page keeps it in local storage at `forest-test/proving`.

The proofs page keeps nothing itself; the browser keeps the proofs' setup files, 49 MB, in its cache
for up to a year, as long as it chooses to (The proofs page).

## Limits

- **A passkey made before the rebuild shows in the browser's window until it is picked.** The old
  app named its passkeys Forest, as a new main passkey is named, so a device that knows no passkey
  offers both, alike. Picked, it is refused and dropped where the browser can; a browser that
  cannot drop it, or a manager that ignores it, leaves it there.
- **A sign-in window the person closed looks like none there.** The browser can't tell them apart,
  so making a passkey is always the person's own choice. Start's look tells them apart by time
  alone (`QUICK_NONE_MS`, a second): Chrome says none within half a second, faster than a person
  sees a window and closes it. A browser that took longer to say none would answer `NoAnswer` each
  time, and the person would need `make`.
- **Start's look finds only this browser's own passkeys, and only in Chrome:** a passkey on the
  person's phone, or in a manager this browser does not reach, is not found, and Start makes a
  second Forest. Safari and Firefox have no such look, so there Start makes one at once. Only
  `ask`, with the phone's QR code, reaches those.
- **A host's public feed shows the order entries arrive.** Writes close together for several of a
  person's folders can be guessed to be one person's. The spare means the first AI app on a profile
  connects with no write there; a later one writes first, and ending ends each key one after
  another (`connector/README.md`, What a host can see). Nothing delays the writes a person makes;
  the app's own never go in the quiet after a buy, and top-ups and renewals of the proofs on the
  index's lists go at least an hour apart at a host; a folder's first proofs and those its start
  owed go as soon as they can, a minute apart (Trust).
- **No wiping of memory:** JavaScript cannot promise the seed's bytes are erased.
- **The standards' code was tested in Node only.** The test page is where it is seen working on
  phones.
- **A folder not yet listed is found only when the app tries to start it,** at a host that holds
  it: `startFolder` reads first and says `AlreadyStarted`. A folder is listed at the next opening of
  the device that started it, so a device lost before then leaves it unlisted.
- **Two devices writing the list within about a second can drop one's folder from it,** until the
  next opening of any device that knows it. The later write wins, and a host answers `older` only to
  a write dated before the list it holds, not to one built from an older read. A folder known to one
  device only, dropped, and that device never opened again, is found as above.
- **The app has no way of its own to change a folder's hosts.** The standard lets a person leave a
  host (the hosts README, Hosts): the host must take a profile entry that names others. The app's
  own way to do it comes when a second host exists; there is one host today, ours. A device follows
  a change of hosts another app made all the same: it reads every host any copy names and writes
  where the newest names. That way brings the backups and the list of started folders with it, and
  writes again what ended keys wrote, which a host joining takes from no ended key.
- **A folder whose profile entry another app deleted cannot be started here.** After a delete no
  host holds the counts, so a start at folder key 1 and knock key 1 would be open to keys of an
  earlier life that held them (the hosts README, Limits). No app deletes one today.
- **A review or a report tried again after the other member gave a newer handshake pays again,**
  since the entry changes; so does one whose subject changed between the tries, where their folder
  shows a profile id by then that it did not before.
- **A removed review or report still names its folder:** a delete stays at its path, the other
  folder's id in hex, and is sent only over one that is there, so anyone who reads the folder sees
  that it once held one about that folder.
- **A write can lose to a copy on a host it could not read.** A write goes on when some host the
  folder names does not answer, and says which: an entry that host holds at the same path, dated
  later, still wins there and wherever it is copied.
- **With more than one host, a write that one host misses can be paid twice at the others, leave a
  photo missing at one, or leave one host unfunded.** That comes with the second host; there is one
  today, ours.
- **A listing's write tried again after another device changed or removed the listing puts the old
  one back.**
- **A clock more than ten minutes behind** reads every profile entry as dated ahead: each step stops
  and says so, until the clock is right.
- **Our host sells packs in Stripe's test mode:** a test card pays, and no money buys credits there
  yet. A host that charges for writes, as the host does, takes nothing for a folder with none:
  adding a backup to a folder with none fails and is undone; a market profile is funded where its
  host asks (Credits).
- **A market profile started in the screens can be tied to its Profiles folder by time:** Start
  refills the stock where it is due right before it funds the new folder
  (`screens/flows/profiles.ts`), so the host sees a buy with the Profiles folder's key and a new
  folder funded with pieces seconds later. A newcomer's first start always does: their stock is due
  until it is first bought. Other refills come at a random time.
- **The first stock waits for the Profiles folder to start:** a gift lands before it (The checks),
  and only its started key buys.
- **Lack of credits is read from a host's words:** a host refuses an entry its folder's balance
  cannot pay with the standard's own-choice code, `refused`, and says why only in its message,
  "costs …". A host that words it otherwise is not funded, and its refusal is given as it is.
- **A host whose rate for entries is below what it charges** refuses the start once funded, and each
  try funds again, its pieces staying in that folder's balance.
- **Funding pays the price of what the host refused, not only what was missing.** The surplus stays
  in that profile's balance. Exact funding comes when the host's refusal says what is missing.
- **A stock run out before its refill is due leaves the steps that pay waiting,** `NeedsPieces`, for
  up to an hour, or until credits come in while the balance pays for none: nothing buys beside a
  spend. A stock of 20 to 100 pieces makes it rare. Only a listing gets an answer that it waits and
  goes by itself; a start, a knock, a review or a report, a People write and a profile's proofs are
  refused, `NeedsPieces`, and the person tries again.
- **A listing that waits goes only while the app is open with the seed held:** closed by the time it
  goes up by, it goes at the next opening once the passkey is asked. It is kept on that device alone:
  another device does not see it, and a device lost loses it, its photos with it, unposted.
- **A listing that waits is not shown on its profile** until it is written: the screens say by when
  it goes up only as Post answers.
- **The total ties the person's profiles together by time:** it reads each started profile's balance,
  each request signed with that profile's own key, one after another in a few seconds, so the host
  that holds them sees reads for several folders from one device close together. Reading them one at
  a time keeps them from being side by side, not from being near.
- **A top-up's times are kept on the device:** two devices of the same person can each top up the
  same profile the same day, 2 credits at most. Top-ups run only when the app opens with the seed
  held: an AI app that spends a profile's balance down waits until then. Like any funding, a top-up
  is pieces spent into that profile's folder, never beside a buy, and at most one an hour at a host.
- **Buys of 100 pieces at most are our host's own choice** (`maxBuy`), which its directory does not
  say: a host with a smaller one refuses a refill's buy, `too_many`, and the stock stays as it was.
- **The test page posts photos as picked:** only Post makes them ready (`readyPhoto`), so a phone's
  photo that says where it was taken is refused there. An AI app adds none (`connector/README.md`).
- **What credits buy is an estimate** from two sizes: a usual listing with no photo, measured
  once, and a photo above every camera photo measured. A film scan can cost more, and so can a
  listing with a long description. It reads one host's rates.
- **A listing's photo is a JPEG or a PNG:** our host also takes MP4, which can say where it was
  taken in a way the check does not read, so a listing refuses it, and any other type.
- **Photos posted before the write read them are not read again:** a change names them again and
  sends nothing (`kept`), so one the test page posted as picked keeps what it carried at the host
  until its listing is removed.
- **What a phone's browser adds to its own JPEG is not seen:** `readyPhoto` takes out whatever it
  holds beside the picture, and the browser test runs it in Chromium, and WebKit on Linux, which is
  not Safari on a phone.
- **Proofs made while the stock is short are made again:** their write is funded only once its host
  refuses it, so where the stock cannot fund it (`NeedsPieces`) the proofs just made are not kept,
  and the next call proves them again.
- **A browser with no `navigator.locks` gives the test page's turns to one page only:** two of its
  pages open at once can still each write the credits text over the other's, the one saved last
  winning.
- **Two pages refilling at once can each buy up to the stock's size:** each reads the stock due before
  either keeps its buy. Both are paid and kept, pieces the stock holds.
- **A buy answered with pieces that do not check is dropped, and what the host took for it is
  lost:** the same buy would get the same answer.
- **A buy the host was paid for is dropped where the host then refuses it in its own words,** as
  `not_signed` once the key that bought ended: its pieces are lost, one buy's at most.
- **A payment its host answers with neither credits nor its word that it is done stays kept,** and
  is tried again at each start.
- **A device lost loses its stock, any payment not yet redeemed and any listing that waits:** the
  stock is 5 credits at most, more only while a listing waits for what it bought on top; an
  unredeemed pack stays at the host, and no one can redeem it without its id.
- **A market profile started at some of its hosts and not others is not finished by a second try:**
  it is given back as started. Funding works only at a host where the Profiles folder has a stock.
- **The backup's folder stays at the hosts the Profiles folder named when it was added,** and
  unlocking must ask one of those.
- **A backup cannot exclude the main passkey:** its id is recorded nowhere, so a manager that keeps
  the main passkey takes a backup beside it, unless this device knows the main passkey's id. Then
  one manager holds both, and losing it loses both.
- **A page closed while a backup was added leaves what it got to:** the passkey alone, where it
  closed before the record; the record too, where it closed before the folder started, and the list
  shows that backup until a second add finishes it or it is removed. A second try needs the
  passkey's id, which only a caller that kept it before adding has: otherwise the passkey stays in
  its manager, named for its day, and opens nothing.
- **Removing a backup leaves its folder at its hosts,** without the seed. And it cannot help against
  someone who read the seed before: it stops later reads only.
- **A check's gift pays at one host,** the verifier's: a Profiles folder at other hosts too cannot
  start on it alone, since they take no start without credits.
- **What a gift came to is known on the device that finished the check:** another device, or one
  that kept nothing, shows no outcome, only the credits in the total.
- **The checks' state says no time an ID check ends:** the verifier serves none, in `GET /` or
  when a check opens.
- **The screens and the test page keep their checks apart:** a check begun on one is not finished
  on the other.
- **The payment page's frame is known to work only by the frame inside it:** the verifier's page
  says nothing before the person has paid, so a page whose Stripe form has not loaded within 20
  seconds goes by the door, and its payment is dropped for one on Stripe's own page. A word from the
  page once Stripe's form shows would say it plainly.
- **Firefox does not tell a page its camera is refused in a frame:** there the frame stays, showing
  Didit's own help for the camera, and the screens' own way to the door is the way out.
- **A check's frame lets in Didit's page at `verify.didit.me` alone:** a Didit page served from a
  domain of our own would be refused until `frame-src` names it, and the frame would go by the door.
- **A check's frame allows no location:** Didit's docs list `geolocation` among what its frame may
  use, and a Didit check with a location step would show there that location is off.
- **A finished check lives on the device alone until it is kept:** a page closed the moment its
  answer arrives, and not opened again within the hour, loses the facts list and the gift.
- **A finished check is locked to the seed, not to the page** (What a device keeps):
  what reads the browser's storage cannot open it, but a script running in the page while the seed
  is held could, as it could use the seed.
- **A gift asked of a verifier whose gift host is not the person's is spent:** the face gift comes
  once per number, and the inside redeems none at a host the caller does not name.
- **A signature fetched from what the verifier holds has no facts list:** it backs a verification
  proof, never a facts proof. The list comes only with the answer that signed it, within its hour.
- **No verifier says which of its facts is a name:** its `GET /` names each key's facts, not which
  is a person's name, so the app keeps them as a setting beside each trusted verifier key (People),
  ours by default: the Forest verifier's ID and strong keys list `full_name`, `first_name` and
  `last_name`; its face key, none. A verifier that renames them shows no name until the setting
  follows.
- **A device clock more than ten minutes off makes proofs every reader refuses.**
- **The time rule rests on the host's word for when a message came,** so a host that lies about it
  can make an old proof read as fresh. Our host is the only one today.
- **A proof is checked against the writer's profile entry as the read gives it,** a kept copy
  included, so it still reads as shown after the writer deleted their folder: it says what was
  shown then.
- **No browser test makes or checks a proof for one reader:** they run in the worker a profile's
  proofs run in, and the test page's People section calls them, but its browser test asks with a
  face check alone, which holds no name, so nothing is made or checked there.
- **A removed connection still names the other.** Its delete stays current at `connection/<id>`,
  and the id is the other's folder id, so anyone who reads a People folder sees that it once held a
  connection with that folder: this app sends a delete only over one it finds there. A delete proves
  no more: never that the other held one too, and another app may write one over nothing. A hash of
  the id would hide nothing: anyone can hash a folder id they know.
- **A device clock ahead makes a new ask wait after a removal:** the removal is dated by that clock
  where it is later than the asks read, and an ask counts only once the host's time of it passes
  the removal's, so one sent sooner brings nothing back until a later one. A host holds back entries
  dated more than ten minutes ahead, so the wait is ten minutes at most. An ask of mine this device
  had not read, sent from another device less than its clock is behind before the removal, still
  counts after it.
- **A connection written again after a lost answer pays twice when its subject changed between the
  tries:** where the other's folder shows a profile id by then that it did not before, the second
  try names them by it, which no host holds yet.
- **The other's People folder is read only at the hosts the caller gives,** our one host today: a
  folder held elsewhere reads as holding no connection, and a write with it is refused as no People
  profile.
- **For a gift's hour, whoever runs both the verifier and the host can tie the Profiles folder to a
  check** (the verifier's Limits).
- **The host's client is written against services' own pin of the standards** and runs here on
  `STANDARD`'s: the tests run it so, and a move of either pin is checked there.
- **No Android phone and no older phone has been measured,** so the thread rule, its 4 GB line and
  the first proof's 60 s are not yet seen to hold on them (The proofs page).
- **Only Chromium's browsers tell a device's memory, and roughly:** `navigator.deviceMemory` is
  rounded to a power of two and stops at 8, so a 3 GB phone says 2 and proves on one thread, and a
  6 GB phone says 4 and keeps up to four. Firefox says nothing, so a computer running it proves on
  up to four threads until a run there does not finish.
- **The first proof's 60 s come from one machine and one iPhone, not from a slow phone** (Proofs, Why
  60 s). Chromium's CPU throttling slows the page's own thread and not the workers where proofs are
  made, so it is no stand-in for a slower device: the factor of ten is an estimate. A device more
  than ten times slower than an iPhone 17 at its first proof on several threads may be cut, and then
  proves on one thread from then on: slower, never wrong.
- **A browser where a run on several threads hangs waits 60 s, once, before its proof is made on one
  thread,** and its runs after start on one. None is known: the one seen, Playwright's WebKit, hung
  because the browser test's routes aborted snarkjs's threads (Proofs). A person who leaves the page
  before the 60 s pass clears the mark (`pagehide`), and waits again on their next visit.
- **A page a phone ended in the background mid-run counts as a run that did not finish:** where the
  browser fires no `pagehide` first, the mark stays set, and that device proves on one thread from
  then on: slower, never wrong.
- **A proof that names the profile's id but does not check is found only by a call that has a proof
  to make.** A call with nothing missing stops at the folder (Proofs) and leaves it. Only a writer of
  the folder could put one there, and every reader's check refuses it all the same.
- **A host that missed a proof is not sent it again by a later call,** which stops when the hosts it
  read hold every proof. There is one host today, ours; bringing a folder's hosts level comes with
  the app's own way to change its hosts, when a second host exists.
- **A write that stops halfway on one host** leaves part of a call's proofs there; a second call
  makes and writes the rest.
- **Any page of ours may start a `blob:` worker,** not only snarkjs's threads: one policy serves
  every path, and a separate one for worker files is not built. Scripts still come only from the
  app's address (`script-src 'self'`).
- **No browser tells a page its WebAssembly memory,** where the proofs do most of their work, so
  nothing in the app sees how close a proof comes to the device's limit: a proof that runs out of
  memory shows as the page stopping or reloading. Measured from outside the browser, Chromium here
  peaked at 389 MB proving on one thread and 758 MB on four (The proofs page).
- **What taking the index's lists in costs on a phone is not measured:** headless Chromium took in
  10,000 lines in 1.8 s for the reports list and 2.5 s for the trust list (The proofs page); no phone
  has run that step. Each proof made on an index's list takes the whole list in, in the worker.
- **Each proof's setup was made by one party,** the Forest Foundation, which could make a false proof
  with it: the verification, facts, reports and trust setups alike (the standards' verifiers and
  indexes READMEs, Limits).
- **A market profile waiting on the index takes each new trust list in, once a page load:** where a
  list does not hold the person, the next one the index signs is fetched and taken in again, whole,
  until one does.
- **A folder whose start could not prove is not counted till the next call brings its proofs,** nor
  are its listings listed, and the screens say nothing of it. That call comes a minute after a start
  the screens made, past the quiet after a buy; after any other start, at the next call.
- **A newcomer's first proofs still wait, a few minutes to half an hour.** Each holds them back:
  - the quiet after a buy, up to half an hour: their first start buys the stock (Credits), so
    People's first reports proof may wait that long, and a refill that comes between People's and a
    market profile's puts a new quiet before the next;
  - the index's signing: about a minute after People's write, asked again 2 minutes on, then every
    10 minutes if it is slower;
  - a minute between two calls, so each further profile's first proof comes a minute after the one
    before;
  - the seed's hold, 15 minutes from the last action: a call due once it lapses waits for the next
    hold, so a person who leaves during the quiet gets their first proofs when they next come back.
- **The proofs on the index's lists are renewed only while the app is open with the seed held,** from
  the moment half their days are left, 15 at our index: a person who opens the app less often lets
  them run out, and the index shows their profiles as Outdated, with no trust, until they open it
  again.
- **A market profile shows the numbers of the trust list it was proved on** until its proof nears its
  end: a newer list with other numbers is proved again only from then, up to 15 days later at our
  index.
- **One index at a time:** the app proves to the one its build names; a folder's proofs under another
  index key are left as they are, neither renewed nor removed.
- **Whoever runs both the host and the notify service can join a folder to an email:** the host
  pings a push address for that folder, and the service holds that address for the email. Both are
  ours today.
- **Morning emails turned on after connecting an AI app are not cleared by what it reads:** the row
  carries the push addresses as they were at connect, so its reads still bring a morning email until
  the person changes which profiles it shares, or connects again.
- **The waitlist's 202 is not "on the list":** the service answers before it adds the email, and an
  email Resend refuses, or one past the day's cap, is left off with nothing to say so (services'
  `notify/README.md`). So a screen says the email was sent, not that it is on the list.
- **A morning email can come for news already read or written:** the host pings a folder at most
  once every 10 seconds, and once more at their end where news came within them, so a message read
  within seconds of arriving can set the news again after it was cleared. A conversation a profile
  starts pings it too: its own knock is how its folder lists the conversation, and knocks are
  unsigned, so no host can tell the starter's apart. A seen the service did not take is not sent
  again.
- **A message from a member with no check can still bring one morning email,** where no AI app
  checks that profile: the host pings for it as for any other. The connector neither shows nor
  counts it, so its check clears the news; with none, opening Messages clears it. The screens show
  such a message today, and are to hide it as the connector does (`memberChecks`).
- **A push address can stay at the service with no entry naming it,** where the write that keeps it
  got no answer and no host took it. The host pings it until the profile is given one again, when
  Morning emails next opens, and no seen clears it, so one morning email can come for news already
  read. It goes with the email when morning emails are turned off.
- **Two devices turning morning emails on at once can leave one's email at the service with no
  secret kept:** the later write wins, and only that email's stop link removes the other.
- **Unread is counted on each device for itself:** a conversation opened on one device stays unread
  on another, and a profile's first listing on a device counts nothing. A host that did not answer
  leaves that profile's count where it was, named in `failed`.
- **Connecting has limits of its own,** among them that whoever runs the connector sees each row's
  secret as it is handed over, that a token has no end until the person ends the connection or 90
  days pass with no call, and that a stranger can fill the connector's table to its caps and keep
  every sign-in out (`connector/README.md`, Its limits).

## The test page

`test-page/` holds four pages. The root, `index.html`, served at app.forest.foundation and at every
path without a dot, draws the app's screens (The screens); the other three are bare, with no design.

The test page, `test/index.html`, at `/test`, is one bare page for a phone, and asks not to be
indexed. Its first line says that Forest is being rebuilt and that this is a test page. It reads
top to bottom in the order to do things: the passkey, then the first run, then the ID check, then
credits, then a verified profile, then listings, then People, then reviews and reports, then other
checks.

**The passkey** (`test-page/getting-in.ts`) has two buttons, in the words the real Start will use.
"I already use Forest" asks for the passkeys this device used. Knowing none, or when those did not
answer the tap before, it opens the browser's own window for any Forest passkey, backups included.
"I'm new here" makes one, in one tap: the browser's window and the device's unlock are what the
person confirms, and a manager that keeps a passkey this device knows refuses.

Under them, one plain line says where the person stands after every try, from any button: no
passkey in use yet and which button to tap; the passkey in use; or why the last try failed, in a
sentence the person can act on, and, with a passkey in use, that it still is. A passkey from the old
app reads: "This passkey is from the old app and no longer works. If you already made a new Forest
passkey, tap I already use Forest and pick the other one. If not, tap I'm new here.", with whether
the browser could remove it. A second line gives the inside's error name and code. A step pressed
with no passkey in use shows the same line, pointing at the two buttons; a step that asks for the
passkey again, coming back from the check or after the 15 minutes, and does not get it says why in
the same words, in its own output and in the line; neither shows an error. Below the lines, each
try's steps, timed: its kind, and the unlock, which reads a backup's folder at the hosts in
`test-page/hosts.ts`.

**The first run** takes one real face check from the page, by hand, against the Forest Foundation's
verifier and host (`test-page/first-run.ts`). One button for each step, each showing its result and
its time, and where it stopped when it failed:

1. Read the verifier at https://verifier.forest.foundation, under that name, and show the texts it
   serves for a face check, what the check does and what deleting a face means, and the line the
   person ticks, "I am 18 or older and I agree".
2. Once that line is ticked, open a face check, with this page to come back to, and go to its page.
   Or, 2b, take it here, in a frame below the button (The checks, In a frame): once its page says
   the person is through, the frame closes and the line says to finish the check; where the frame
   does not answer within 20 seconds, or the camera is refused in it, the page goes to the check's
   page, as 2 does.
3. Back on the page, with anything the check's page adds to the address, finish the check.
4. Redeem the gift at https://host.forest.foundation.
5. Start the Profiles folder there.
6. Keep the signature, which ends the run.
7. Show the Profiles folder's balance there and what the verifier holds for this person.

A last button, Forget this run, clears what the run keeps on this device, on a second tap within
10 seconds, after saying what will be lost. Each button is off while its step runs.

What must survive the trip is kept on the device (What a device keeps), and nothing kept is
replaced: step 2 opens nothing while this device keeps a check under way or a finished one, and says
which step is next. Coming back to a fresh page, a line above the buttons says which step is next,
another says which passkey the run uses whenever it is not the one in use above, and the step asks
for the run's passkey on the tap. Where the verifier opens no face check, `face_kept` or
`face_tries_used`, which it answers first, the page asks what it holds: with a face signature for
this person, it says the verifier has a face check for them already, and the run goes on with that
signature, with no facts list and no gift; with none, it says so, and keeps nothing. Every refusal
shows its own code, as the inside gives it: the verifier's `VerifierSaid` and the host's
`HostSaid`, and the inside's own errors by name. Credits show as the host's client writes them.

A check opens only from https://app.forest.foundation/test: the page sends its own address to come
back to, and the verifier takes no other origin (`bad_return_url`), which the page explains. A check
opened elsewhere, under a passkey made for that page, would put the person's real face at the
verifier's provider under that passkey's number, and the person's own passkey's check would then be
refused as a face seen before.

**The ID check** takes one real ID check from the page, by hand, at the same verifier, paid at
Stripe (`test-page/id-check.ts`). One button for each step, as the first run has:

1. Read the verifier and show its texts for an ID check: what the check does, the line the person
   ticks, and the right to cancel, a second line to tick; whether it is for sale, at what price and
   for how many tries; that Stripe is in test mode, when it is, with Stripe's test card; and the
   gift. Then the person picks the country of their document, from every country of ISO 3166-1
   (`test-page/countries.ts`), and a way: photo, for any country, or strong, where the verifier
   lists the country, with its government step. The document's type is not asked: the check's page
   asks it.
2. Once both lines are ticked and a country picked, pay on Stripe's own page, which sends the person
   back here. Or, 2b, pay here, in a frame below the button: the verifier's payment page, with
   Stripe's form in it. Once it says the person has paid, the frame closes and the line says to open
   the check; where it does not answer, this payment is cancelled and a new one made on Stripe's
   page, as 2 does.
3. Open the check, on the way and country picked, and go to its page. They can change before each
   check opens: the verifier takes them with each check, not with the payment. While a check is
   open, 3 is refused, as opening another would delete it at the verifier's provider, passed or
   not, and use a try; Back to the check's page goes to it again. Or, 3b, take it here, in a frame,
   as the first run's 2b does; the strong way in a country of identity apps opens its page on its
   own, as 3 does, and says why.
4. Back on the page, finish the check. Its answer lost and asked for again over an hour later is
   `session_used`: the page then keeps the signatures the verifier holds for the person, and says
   their facts lists and the gift are gone. A check asked for after its time is over is
   `check_ended`: the page says it ended, its price not taken, and that a new one starts with a new
   payment, and keeps the payment as one that opens no check any more.
5. Redeem the gift at https://host.forest.foundation, into the Profiles folder.
6. Keep the signatures there, whether the gift is redeemed or not: one left is kept alone for 5.

Cancel this ID check cancels a payment whose price was not taken, which releases its hold at
Stripe, and forgets the ID check on the device; a payment that holds nothing is forgotten too. Once
a check gave a new signature, its price is taken: Cancel says so, and to finish an open one. Forget
this check clears the device, after a first tap that says what it loses, as the first run's does;
nothing changes at the verifier, which cancels a hold no check used on its own, later.

The payment and the choice are kept, locked, before Stripe's page opens (What a device keeps), and
the address the person comes back to loses what Stripe's page or the check's page added to it.
Nothing kept is replaced: paying is refused while an ID check is kept. A line above the buttons
says which step is next and, once a step has asked for the passkey, how many tries are left: the
payment's, as the verifier counted them when a check last opened, or before the first as many as the
ID check is sold for; and, where the line names a way and a country the verifier gives tries of their
own, fewer if those are fewer, counted on the device from the strong checks it opened, since the
verifier's count is the payment's alone. All the section's buttons are off while one of its steps
runs. Every refusal shows its code and, under it, what the person can
do (`test-page/id-refusals.ts`): try again; wait and ask again, `not_approved`; start a new check,
after a refusal another try can pass, on the same payment while it has a try, on another way or
country once the picked way has none, else by cancelling and paying again; or nothing more, as when
the verifier counts the person already on another seed. `known_name` is not that: another document
may pass. When the verifier sells no ID check, step 1 says so, and nothing can be paid for.

The Profiles folder is the one the first run started: keeping before it is started is `NotStarted`,
and the page says the first run's 5 starts it. An ID check opens only from
https://app.forest.foundation/test, by the first run's rule: Stripe and the check's page send the
person back to the page that sent them, the verifier takes no other origin (`bad_return_url`), and
the page says why.

**Credits** (`test-page/credits.ts`), on the Profiles folder the first run started, at
https://host.forest.foundation, one button each: its balance; what the host sells, its rates and
packs; buy the smallest pack, which goes to Stripe's page, in test mode at our host, and comes back
to this page; buy the stock, which first redeems the packs paid for and buys only when the stock is
due; show the stock; start a market profile under the label typed in, with its verification
proofs, funded from the stock where the host asks, saying how many went in its start or why they
are owed, then show its balance; and fund it with 2 pieces more from the stock
(`fundFolder`), so a profile shared with an AI app has credits to answer messages with. Buying
pieces, starting a profile and funding it write to the host. Each button reads the passkey in use
once.

**A verified profile** (`test-page/verified.ts`), for a label typed in: Start starts its folder at
the host; Make makes and keeps its verification proofs, saying the device's cores, its memory where
the browser tells it, whether the mark is set, and the threads the run takes and why; after a run
cut for time, that no proof came on those threads in 60 s, so it was made again on one, and the mark
set. Both put the
folder's id where Read takes it. Read reads any folder id, with no passkey, as anyone's app would,
and checks each proof: one by a key this page trusts, the keys the verifier in `test-page/hosts.ts`
offers, is named by it; any other line starts "by a key this page does not trust". Starting a market
profile's folder needs credits at its host: Credits, above, funds and starts it under the same
label. Start here sends none, so a host refuses it; Start says where to go when the host refuses,
and Make when the folder is not started. Make pays for its write from the stock Credits buys, only
where the host refuses it for lack of credits, and says what it funded; where the stock is short,
it says to buy the stock under Credits and Make again. The signatures it proves from are those the
first run kept.

**Listings** (`test-page/listings.ts`), bare: a market profile picked from the labels the shapes
name, started under Credits, above, with the same label; the fields its market asks of that role as
plain inputs, in the format's order, each under the format's question with its `takes` as the
placeholder, and, where the format's `when` makes a field apply only for some answers, a line under
the question saying so in the format's labels, such as "only when Subjects includes Languages": a
choice a select, a photo a file input, a text, a link and a number as typed, and a
price, a place, a date or a list of texts typed as JSON. An input left empty leaves its field out.
Post writes the listing, its photos as picked, under the id in its box, a new one when the box is
empty, so posting again changes it; List reads the profile's listings, each with whether it fits and why not, and each
photo read back by its hash; Remove writes a delete at the id. Posting and removing write to the
host, funded from the stock where the host asks. Nothing of it is kept on the device.

**People** (`test-page/people.ts`), bare: Start People starts the person's People profile, with its
verification proofs, funded from the stock where the host asks, and says its folder id, which the
other person types, and how many proofs went in its start or why they are owed. Ask sends
a connect to the People folder id typed, in the conversation of the two where one is read, with the
words typed and the person's name where a signature kept in the Profiles folder holds one; answering
is asking back. See asks reads, for each conversation of two, where the two stand, their words and
their name checked then, and whether they hold a connection about the person; it writes nothing.
Write writes the person's connection with the folder typed once both have asked, and Remove deletes
it, each funded from the stock where the host asks. The keys it trusts, and the name facts beside
them, are the inside's default, the verifier's in `test-page/hosts.ts` (`trustedOf`). It keeps
nothing of its own: it spends from the credits part's text, and sets the mark while a name proof is
made (`test-page/mark.ts`).

**Reviews and reports** (`test-page/feedback.ts`), bare: a profile picked from the labels the
shapes name, People too. Read lists its conversations, each with its other member, the handshakes
in its messages, whether each holds and why not, each that holds in a message not shown, and the
last that holds from them. So that two
people can try it, Start begins a conversation with a folder id, and Give gives the other member of
one a handshake, both from the stock. Review and Report write one about the other member of the
conversation picked by its number in the list read last, carrying the last handshake that holds
from them, and say whom it names and what the write was funded with; a listing is typed as JSON.
List reads the profile's own, each with whether it fits and why not; Remove deletes the one of the
kind picked about the folder id typed. Nothing of it is kept on the device.

**Other checks**, below reviews and reports, write to no host: the first of the 24 words, the keys
for a label with each step timed, a signed profile entry and a locked entry built and checked in the page,
and `GET /` of the hosts.

The connect page, `test/connect/index.html`, at `/test/connect`, is where a connector sends the
browser while an AI app signs in, with its request in the address. It goes on only for a connector
listed in `test-page/connectors.ts`, and asks that connector what the request holds as it opens
(Connecting an AI app): anyone can make up a link, and only its connector can check it. It shows
only the connector's answer: the AI app's name, the full origin the browser goes back to, and the
date and time the request is good until. A request the connector does not answer for shows nothing
to connect. Its one way in is "I already use Forest", with the same line under it: a person with
no passkey makes one on the test page first. Once a passkey unlocks, it lists the person's started
profiles to tick, and their connections, each with an End; opened with no request, it lists the
connections alone, so any device the passkey unlocks ends them. Connect connects the ticked
profiles and sends the browser back to the AI app; No sends it back through the connector, which
tells the AI app the person said no. Each button is off while its step runs, and its steps are
timed, as on the test page. It asks not to be indexed. The real screen replaces it.

Their deploy settings are in `vercel.json`: the build; rewrites that serve the test page at `/test`,
the connect page at `/test/connect`, the proofs page at `/test/proofs`, and the root at every other
path without a dot, so old links land on its one line; and headers. Among them: a strict
Content-Security-Policy that lets the pages reach only their own address, those hosts, the verifier
and the connectors listed, frame only the verifier's pages and Didit's (`frame-src`), compile WebAssembly (`'wasm-unsafe-eval'`, for the proofs, and for the
verifiers package, which compiles it as it loads) but run no `eval`, and start their own workers and
workers from `blob:` URLs, which snarkjs starts as its threads; a Cross-Origin-Opener-Policy of
`same-origin`, so no other site's window keeps a handle on them; and a year's cache for the proofs'
setup files. One policy serves every path, a line break in it or not, so nothing turns on how Vercel
would merge two. It lets any page of ours start a `blob:` worker, not only snarkjs: scripts still
come only from the app's address (`script-src 'self'`), and that is the price of one policy that
works in every browser (Limits). The
Vercel project builds this repo's root, on Node 24.

### The proofs page

`test/proofs/index.html`, at `/test/proofs` and linked from `/test`, makes every proof Forest uses on
the device, in the browser, and times it. No passkey, host, verifier or index: it makes what it needs
with throwaway keys, writes nothing and keeps nothing. Each run is its own worker
(`test-page/proofs/`), so the page stays alive while it works. Three buttons make the proofs on one
thread, two, or up to four, never more than the device's cores; a fourth takes in two lists of
10,000 lines.

- **A run:** a throwaway verifier key signs for a made-up person, with three facts; from that, a
  verification proof kept in a folder, one made for one reader, and a facts proof showing one fact.
  A throwaway index key writes a reports list naming 24 labels and a trust list, about a hundred
  lines each (`listBytes`), which the app takes in (`readList`); from them, a reports proof, six
  proofs of four labels in a row, and a trust proof. Each is checked with its own check.
- **How to read the table:** a row for each step, a column for each run, side by side in the order
  they ran. "setup files, 6.2 MB" names both files' size; its cell is the time to fetch them and where
  from: "network", "cache", "part cache", or "not told" where the browser does not say; "above" where
  the proof uses the files fetched for the one before it, as the one for one reader does. "made in" is
  the time to make the proof; "checked in" the time to check it, and whether it checked. While a step
  runs, its row counts the seconds. "start the worker, load the code" opens each run, and "threads"
  is how many the worker set, the worker's own one or snarkjs's, as it counted the cores; "all five,
  made" is the five "made in" times added up; "all five, from the worker's start" is the whole run,
  fetching and checking with it; "every one checked", yes or NO.
- **A later run** starts a new worker, as a returning person's visit does, and takes the setup files
  from the browser's cache where it kept them: its fetch times are a returning person's wait. A
  browser that did not keep a file, as a private window may not, fetches it again, and the cell says
  so.
- **The block** is the page's text, to copy whole: the browser's line, its cores, and every run.
- **One thread, two or four.** The app proves on up to four threads (Proofs). One thread is the
  worker's own: snarkjs works on several only through workers it starts from `blob:` URLs, so the
  worker takes `Worker` away from its own global and snarkjs proves where it is (`oneThread`,
  `inside/threads.ts`), building its curve once for every proof after, where snarkjs's own
  `singleThread` option would build it again for each. Two and four tell snarkjs fewer cores than
  the device has, never more than it has (`threads`, the same file), and snarkjs starts that many
  threads.
  The app's one policy lets a worker start them (`vercel.json`). In headless Chromium on a 4-core
  machine, all five were made in 42.6 s on one thread, 25.9 s on two and 16.3 s on four ("all five,
  made").
- **Taking a list in.** The fourth button has a throwaway index write a reports list and a trust list
  of 10,000 lines each, for people made up (`listBytes`), and the app take each in whole
  (`readList`), as it takes an index's: the writing and the taking in timed apart, and a line of each
  looked up once its time is taken. `readList` is one call, so while it runs its row counts the
  seconds, the only progress there is. The standards give about 4 s on a server for 10,000 reports
  lines, and ten times that for 100,000 (the indexes' README); in headless Chromium here, 1.8 s for
  the reports list and 2.5 s for the trust list.
- **Memory is not shown.** No browser tells a page its WebAssembly memory, where snarkjs does most of
  its work: Chromium's `measureUserAgentSpecificMemory`, the one way a page has, leaves it out, and
  what it does count is mostly the setup files the run still holds. Measured from outside the
  browser, as the renderer's peak resident memory, Chromium here peaked at 389 MB proving on one
  thread and 758 MB on four. A run that runs out of memory shows as the page stopping or reloading.

**The setup files.** Each proof's witness generator (`.wasm`) and proving key (`.zkey`) are the
standards' own, committed in verifiers/ and indexes/ (`proof/<name>/setup/`) at the commit in
`STANDARD`, so `./standard.sh` fetches them with the rest. The build takes them from `standard/` as
they are (`test-page/setups.ts`) and puts each under `/setups/`, named by its contents, which
`vercel.json` keeps a year: a new setup comes under a new name. The worker fetches each from there,
the app's own address, when its proof first needs it, through the inside (`inside/setups.ts`), which
gives back their bytes; the times and where the files came from are this page's own
(`test-page/proofs/fetched.ts`). Eight files, 49.0 MB, the first run's
download:

| Proof | `.wasm` | `.zkey` |
|---|---|---|
| Verification, both kinds | 3.0 MB | 3.1 MB |
| Facts | 3.7 MB | 14.0 MB |
| Reports | 3.0 MB | 15.8 MB |
| Trust | 2.5 MB | 3.9 MB |

**The old app's leaving.** The app served here before the rebuild left a service worker on every
device that opened it. `test-page/public/sw.js` takes its place: when such a device opens any page
here, it takes over at once, deletes every cache, unregisters itself and reloads the page, which then
runs with no worker. The pages themselves register none.

## The screens

`screens/` is the app a person uses, in React, drawn at the site's root. It calls the inside through
`inside/index.ts`, and shows what it answers: it talks to no host, verifier or Stripe itself, holds
no key, and keeps nothing on the device but through the inside, what it remembers and the notice's
last words (below).

**The look** follows the boards in Forest's design system. Two modes from one set of tokens
(`screens/look/tokens.css`), which every screen uses alone: Night, cream on green, and Paper, green
on cream, following the device's own setting unless You's Appearance picks one. Figtree throughout; the name Forest drawn from Fraunces
(`screens/wordmark.tsx`) and the mark from the old app (`screens/mark.tsx`); Phosphor's icons
(`screens/icons.tsx`). Each market has a colour of its own (`screens/colours.ts`): deep with cream
text for a profile that offers, light with green text for one that looks; three are darker than the
boards draw them, so cream on them reads at 4.5 to 1. One main button a screen. A warning is a sheet
over the screen it is about, which holds the focus and closes on Escape, and once closed leaves one
quiet line. From about 900 pixels wide the places are a rail on the left, and Get verified stands
beside the brand, drawn in the other mode.

**The screens in it:**
- Getting in: Start, which makes a Forest passkey in one tap, and I already use Forest, which asks
  for one, then offers it again or the 24 words; the words make a backup passkey and open Forest
  with it, starting the Profiles folder where the hosts hold none (The backup).
- Get verified (`screens/pages/verify/`): the face check and the ID check, each after the verifier's
  own text, word for word and in full, and the one tick, labelled with its `agree`, empty, the
  button working only once it is ticked; the ID check's country, the way that also confirms it where
  the verifier has one, its price and the right to cancel above Pay. Above the face check's text,
  one line of the app's own: "This is a test network. Your face and its signature are deleted before
  the real launch." The check's page, and the payment, open in a frame of the app's page (The
  checks); where a frame cannot carry on, the page itself, which sends the person back to the root.
  A refusal is a sheet over Get verified; an ID under 18 a screen of its own, whose Close goes back
  to Get verified. Once a check is kept, the screen is Your checks, with no line under its title,
  as You's row of that name opens it. While the verifier's `GET /` says the ID check is not for
  sale, none can be started: Face + ID, with none paid for, shows dimmed, "Not live yet" where its
  price would be, with nothing to press, and a face refusal's sheet says in its quiet line that the
  ID check opens at the real launch, in place of its button.
- Setup, once a check is kept: Your first profiles, then Connect your AI; after it, Home.
- The shell: Home, Messages and You, as tabs on a phone and a rail on a laptop. Home lists the
  profiles started, and New profile shows each market, its roles in a sheet, where Start starts one.
  Search Forest, beside the mark on Home on a phone and under the mark in the rail on a laptop,
  opens the index's search for its words (`INDEX`, `/listings?q=`), or its front with none, in a new
  tab, since leaving the app's tab drops the seed it holds; the app itself asks the index nothing.
- You: one card of rows, each its icon, its name and a short detail: Your checks; Credits, one
  number for all the person holds (`creditsTotal`, Credits), with no page behind it; Your AI;
  Passkeys, with the backups and the 24 words; Email, morning emails, only where a notify service is
  set; About Forest, links to the site, the source and support; and Appearance, Auto, Light (Paper)
  or Dark (Night), applied at once. Forget this device at the foot.
- Your AI, from You: each AI app connected, its name, how many profiles it has and End; then Connect
  an AI. Connect your AI, in setup and from there: one centred group, Add to ChatGPT, Add to Claude
  and Another AI, each with its steps; and the screen an AI app's sign-in lands on, where the person
  picks the profiles it can use.
- A profile (`screens/pages/profile/`): its head in its market's colour, its rating, which opens
  its Reviews, and its listings, each its first photo, title and price. New offer, or New request
  where the role asks, has the market's fields as its shape asks (Listings), each label above its
  field, a field showing once it applies, and photos, shown from memory as the hosts give them back.
  A listing pressed opens filled in, as Edit offer, with Save and, tapped twice, Remove offer.
- Messages (`screens/pages/talk/`): chips for All and each profile, then the conversations, each the
  other person as one of seven animals, picked from their folder id so a person is always the same
  one. Only while the seed is held: opened without it, Messages, or a conversation, asks the passkey
  at once, from the press that opened it, and where there was none, or the person cancels, it is one
  cue alone, a lock and Open your messages. In a conversation, the + gives Shake hands, Proof (a fact from the person's ID check, every
  tick empty, Send proof working once one is ticked) and Photo, not there yet. A proof received is
  checked by itself when the conversation opens, and a fact shows only once its check holds; the
  sender's own says what it showed ("You showed your first name"). Once their handshake holds,
  Review: its score empty till set; a review or report already written opens filled in, with Save
  and a Remove. The other person's page shows the strongest check their folder holds and their
  rating, with Report. Tell Forest, a mail to support naming what it is about, the way to report that
  Forest's online safety record lists, is at the foot of that page, on each review and report shown,
  and on the other person's listing in a conversation.
- On a laptop, Home shows each profile's first two listings, and Messages the list beside the
  conversation. How many conversations have news shows on the Messages tab and on each profile,
  never on a row: the inside keeps which they are only as hashes.

You and the pages under it are in the old look still (`screens/look/old.css`), inside the new
shell. Home shows no ratings on purpose: the app
never asks an index about several of one person's profiles at once, which would tell it they are one
person's; a profile's own page, and the other person's, ask about that one profile alone.

**Coming back.** A check under way, or a payment, where its page opened on its own, sends the
person back to the root, which takes them to Get verified once a page load; Continue there asks the
passkey and the check's answer is waited for. A reload does the same. What the device remembers
between visits, none of it secret, is the passkey in use, the checks done and where each stands,
the profiles' labels, where setup stands, and what You's rows show, as last read: the credits, the
AI apps connected (each its id, name, how many profiles and whether it is ending), and whether
morning emails are off, waiting or on, never the email (`screens/session.ts`). You reads them again
while it is open and the seed is held, at most once a minute (`screens/flows/you.ts`); a credits
total short of a host is not kept.

**The notice.** While the index the app is set to (`INDEX`) sets a notice, one line shows on top of
every screen, those outside the shell too: `notice` in the JSON the index answers at `GET /`, its
words shown as text, never markup (`readNotice`, `inside/notice.ts`). A missing field, a null, an
empty string, an answer that is not JSON or an index that does not answer is no notice, quietly. So
its words are set in one place, the index's own setting, and the line goes everywhere once that is
removed. It is read once a page load, by itself: nothing waits on it, not the app's start, a passkey
or a screen. It does not close. Its strip is full width, in the button's colours, the inverse of the
page in either mode, and takes the device's safe area on top; the screens that fill the window take
its height off theirs, so nothing is cut off under it (`screens/strip.tsx`, `screens/look/strip.css`).
The last words read are kept for the browser's session (What a device keeps).

Morning emails use our notify service unless `VITE_NOTIFY_URL` names another at build time, whose
origin must then join vercel.json's connect-src; set empty, there is none, and You shows no Email
row. A conversation's news comes off once it is opened here, and a profile started carries its
verification proofs (Proofs) and gets its push address (Morning emails). Post makes each photo ready
before it goes (`readyPhoto`, Listings), and where the listing waits for the stock it says by when
it goes up by itself. Once the seed is held, the first time a page load holds it, the screens settle
the credits, send the listings whose time came and top up one shared profile that is low
(Credits), then make the proofs on the index's lists that are due, ours unless `VITE_INDEX_URL`
names another (Trust).

## Run it

Node 24.

```
./standard.sh                  # the standards' keys, hosts, verifiers and conversations at
                               # STANDARD, into standard/, built; the host's client and the
                               # verifier's codes from services at SERVICES, into host/ and
                               # verifier/; the shapes' code and files at SHAPES, into format/
./services.sh                  # the host, the verifier, the index and notify from services
                               # at SERVICES, into services/, for the tests
npm ci
npx playwright install chromium
npm run check                  # the types
npm test                       # node:test: getting in, the hold, the keys, the deploy settings,
                               # the folders, the list, the backup and conversations, with their
                               # handshakes, against the host on loopback, with its pieces, credits
                               # there, its packs paid at its Stripe stand-in, the checks against
                               # the verifier, with its own stand-ins, beside it, their state and
                               # continue across a reload and each refusal's code, their frames'
                               # messages from the verifier's and Didit's origins alone and the
                               # door where a frame cannot carry on, a profile's
                               # verification proofs made, kept and checked there, proofs for one
                               # reader made, sent in a message and checked by that reader, a
                               # market profile's listings posted, funded, read and removed
                               # there, a photo carrying more than its picture refused, what a
                               # photo carries read and taken out, two people asking to connect, their connections written
                               # and removed there, reviews and reports written, refused, read and
                               # removed there, morning emails against notify there, the host
                               # pinging it and its morning round sending through its own
                               # stand-in for Resend, the proofs on the index's lists made,
                               # renewed and spaced against the index and the host on loopback,
                               # and the connector with a stand-in AI app, its message tools,
                               # its listing tools against the index there, and its guard;
                               # the index's notice read, and each answer that is none
npm run build                  # the app at the root and the test pages, into test-page/dist/
npm run test:browser           # Chromium with a virtual passkey that gives a PRF secret, the
                               # message bodies by the shapes' check as Node reads them, the
                               # host's client against the host on loopback, the first run
                               # and the ID check against the verifier and the host there, with
                               # the verifier's stand-in for Stripe, and its credits, a pack
                               # paid on Stripe's page answered here, a phone's photo made
                               # ready and the listing write refusing it as picked, a listing
                               # posted with a photo, one saying where it was taken refused,
                               # changed and removed, a review and a report carrying a
                               # handshake a buyer in Node gave, read and removed, two people on
                               # two devices asking, answering, connecting and one removing, a
                               # profile's proofs made
                               # in the inside's worker and read back, a run on several threads
                               # cut for time and its proof made again on one, each proof made and
                               # checked on the proofs page, on one thread, two and four, two
                               # lists of 10,000 lines taken in, and connecting an AI app end to
                               # end, through the connector behind a TLS front on loopback
                               # (needs openssl), morning emails turned on and off in the
                               # app's screens, against notify and the host there, the index
                               # asked there once the seed is held, a face
                               # check and an ID check through the app's screens, each in a
                               # frame after its tick, the ID check paid in one, a reload at the
                               # root mid-check back at Get verified, face checks refused there
                               # while the ID check is not for sale, each sheet saying when it
                               # opens and, for sale, its button back, the shell's three places
                               # and a sheet that holds the focus, two people in the app's
                               # screens posting an offer with a photo, writing, a proof sent
                               # and checked by itself, a handshake, a review and a report
                               # written, opened filled in and removed, and both checks and the
                               # payment in frames on the test page, with stand-ins for Didit's
                               # page and Stripe's script, and a frame the CSP refuses going by
                               # the door; and the notice's strip on top, Start drawn before it
                               # comes, kept for a reload, the shell fitting under it on a phone
                               # and a laptop, and gone when the index sets none
npm run connector              # the connector, with DATA_DIR and PUBLIC_URL, and VERIFIER_URL
                               # and INDEX_URL where not ours (connector/README.md)
```

Two more, by hand, not in CI:

```
./story.sh                     # one story on every repo's main together, in .mains/: two
                               # strangers each get in, take the face check, buy their stock and
                               # start a market profile with its proof; one posts a listing, the
                               # other finds it at the index by searching, they write and shake
                               # hands, and a review counts at the index; the reviewer's app makes
                               # the proofs on the index's lists, and the review gives a rating in
                               # its search (test/story/). ./story.sh pins runs it on the pins
./cast.sh people|reviews|prove|close|status   # made-up test people on the live host, in every
                               # market, from a recipe and CAST_SECRET (test/cast/README.md)
FOREST_SCREEN=phone npm run test:browser   # every context on a phone's screen
FOREST_BROWSER=webkit npm run test:browser # in WebKit, which has no virtual passkey: each step
                                           # that needs one fails, saying so. The fallback's
                                           # test passes there, cut and in time, and the
                                           # proofs page makes every run, on one thread, two
                                           # and four, though its table says "not told" for
                                           # each fetch, where the test asks Chromium's word
                                           # (5 of 31 passed in Playwright's WebKit 26.6)
```
