# The Forest app

The Forest app and its connector, being rebuilt as one product on one inside. The connector is the
MCP server through which an AI app acts in a person's profiles, with an access key the person handed
it. The inside is a TypeScript library that runs in a browser and in Node, on the standards'
[keys](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/keys/README.md)
and [hosts](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/hosts/README.md)
packages, unchanged, at the commit in `STANDARD`. For now app.forest.foundation serves only a test
page.

So far it builds getting in, the hold, the keys of a profile, the folders and the backup. Later
parts add checks, credits, conversations, the connector and the screens.

## Getting in

- **The seed is a passkey's secret:** its PRF output for the salt `forest-seed-v1`, never stored.
  The salt never changes. The password manager gives the seed only after the device's unlock.
- **Passkeys belong to the page's own host.** On `app.forest.foundation` that gives the passkeys
  people already have. Anywhere else a passkey is made for that host and named "Forest test", so it
  is never taken for the real one.
- **One person, one passkey.** Nothing makes a passkey on its own:
  - `find` only finds. A device that knows its passkeys asks for those, in the browser's own window.
    A device that knows none looks quietly, where the browser can, at the passkeys its password
    managers hold. Finding none, it says so and stops.
  - Then the person chooses: `ask`, whose sheet also reaches a passkey on another device through
    its QR code, or `make`.
  - `make` excludes every passkey the device knows, so a manager that keeps one refuses, and the
    person is told to pick another password manager or device. A manager that gives no secret has
    its new passkey dropped.
- **Two kinds of passkey, said in its user handle,** which every sign-in gives back: 17 bytes, the
  kind's byte (1 for a main passkey, 2 for a backup), then 16 random bytes. A main passkey's seed is
  the person's seed; a backup's opens only the backup's folder (The backup). The handle says it so
  a device that never saw the passkey knows its kind before it uses the seed.
  - Where a manager gives no handle back, the kind the device kept beside the passkey's id is used.
    With neither, the passkey is refused, never guessed: a backup's seed taken for a main one would
    open an empty Forest of its own.
  - A 16-byte handle is the form made before the rebuild, which says no kind. It is refused with its
    own error, "made before the rebuild", and not dropped: removing it is the person's choice.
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
writes, closes, starts again and moves it with the standards' own functions, unchanged:
`profileEntry`, `giveNotes`, `listKey`, `listKnock`, `endKey`, `mergeProfiles`, `readFolder` and
`write`. Hosts are passed in; the inside names none.

- **Start:** the folder's first profile entry. It names the hosts and the label (none on the
  Profiles folder), lists the knock key where the folder takes knocks (every folder but the
  Profiles folder, unless told), folder key 1, the app's key and, but on the Profiles folder, a
  spare with all four rights. Its start is its own time, which makes its keys' ids. A host that
  holds the folder already, or does not answer, stops it: starting afresh would bring back folder
  key 1 and knock key 1, which its earlier keys hold, so a folder that exists is only started again.
- **Read:** the standard's `readFolder`, from the hosts given and every host the profile entry
  names, every copy checked.
- **Write, replace, delete:** entries signed with the app's key, plain or locked with the present
  folder key, in one request to every host the folder names. Each is dated later than the entry it
  replaces, so a slow clock never makes a write lose, and no earlier than the start, before which
  nothing counts.
- **End a handed key:** one profile entry that ends it and lists the next spare, so a spare is
  always listed and connecting an AI app still writes nothing. The standard's `endKey` moves the
  folder key and the knock key on if the ended key held them, and gives every live key its note
  again. Only keys handed out end this way; the app's own key ends when the folder closes.
- **Close:** one profile entry that ends every key, stops knocks (the knock key listed without its
  key), drops the label, so a closed folder no longer says what it was, and moves the start later
  than every entry and profile entry read. Each key ends 1 ms before the start: nothing any of them
  signed counts any more, and none signs at the start itself.
- **Start again:** only a closed folder: a start later than the one before, new keys (the start
  makes new ids), the label back, and the folder key and the knock key one count on, so no key of an
  earlier life opens what the new one locks or reads its knocks.
- **Move:** one profile entry naming the new hosts, sent to them and to every host that holds the
  folder, so a host being left gets it and drops the folder. Then every entry that counts is copied,
  in one request, to each host new to it.

## Writing rules

- **Build on the newest profile entry.** Before any profile entry is written, every host the folder
  names or named is read: the hosts given, then every host any copy names, until none is new. Each
  copy is checked, copies that differ are merged by `mergeProfiles`, which keeps the newer one's
  hosts, and the new entry is dated later than every copy. So a device that was offline never writes
  one built from its older copy: it cannot undo a move, or bring back a key another device ended.
- **Every host the newest copy names must answer,** since one that did not could hold a newer copy.
  A host being left is the one exception, so a person can leave a host that is down.
- **A profile entry goes to every host that could hold the folder:** each the new entry names,
  each that holds it now, and each named one that did not answer. No host taking it means nothing
  changed.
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
  1. Read the person's Profiles folder. The backup's folder goes to the hosts it names.
  2. Make the passkey, of kind backup, named "Forest backup 2026-12-11" for the day it is made
     ("Forest test backup 2026-12-11" off app.forest.foundation), every passkey the device knows
     excluded.
  3. Write the record, `backup/<id>`, in the Profiles folder.
  4. Start the backup's folder: its first profile entry and its `seed` entry, in one request. It has
     no label, takes no knocks and lists one access key, with `write` alone.

  It is done when at least one host took both. A failed add is undone: the seed deleted wherever it
  may have been sent, the record deleted, the passkey dropped. The record comes first, so no backup
  exists without the record that removes it.
- **Listing:** any device holding the seed reads the `backup/` entries of the Profiles folder.
- **Unlocking** only reports: it starts, writes and drops nothing.
  - A main passkey gives its seed with nothing read, so no host learns when a person opens the app,
    and a host that is down locks nobody out.
  - A backup reads its folder, from the hosts given and every host the folder names. The seed in its
    `seed` entry is the person's: followed one step, never further.
  - No `seed` entry, or a closed folder: "This backup was removed." No host asked holds the folder:
    the error names the hosts asked, so the person can name another. No host answered: "Cannot
    reach".
- **Removing**, in this order:
  1. Delete the `seed` entry with the record's key, at every host the backup's folder names. Every
     one must answer and take it.
  2. Then delete the record.
  3. Then drop the passkey at its manager.

  While the first step fails, the record stays, to try again: it holds the only key that deletes the
  seed without the backup passkey.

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

## What a device keeps

The inside keeps nothing. The test page keeps each passkey used on it, its id and its kind, neither
secret: finding asks for those, making excludes them, and a manager that gives no handle back still
has a kind.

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
- **Moving copies entries, not files.** And what an ended key wrote reaches a new host only once a
  live key writes it again: the host takes no entry from an ended key.
- **A host being left that does not answer keeps the folder's entries** as they were. No later step
  asks it, unless a device is given it again.
- **Credits are given only in the tests.** A host that charges for writes, as host-next does, takes
  nothing for a folder with none: starting it fails, and adding a backup fails and is undone.
- **The backup's folder does not move with the Profiles folder.** It stays at the hosts the Profiles
  folder named when it was added, and unlocking must ask one of those.
- **Removing a backup leaves its folder at its hosts,** without the seed. And it cannot help against
  someone who read the seed before: it stops later reads only.

## The test page

`test-page/` is one bare page for a phone, no design, served at app.forest.foundation. Its first
line says that Forest is being rebuilt and that this is a test page. It finds, asks for or makes a
passkey and says its kind, unlocks it, shows the first of the 24 words, makes the keys for a label
and times each step, builds and checks a signed profile entry and a locked entry in the page, and
reads `GET /` of the hosts in `test-page/hosts.ts`, and a backup's folder there when one unlocks.
It writes to no host.

On app.forest.foundation, where the passkeys are the real ones, making one takes a second tap within
10 seconds, so one stray tap never makes a second passkey.

Its deploy settings are in `vercel.json`: the build; a rewrite that serves the page at every path
without a dot, so old links land on it; and headers, among them a strict Content-Security-Policy
that lets the page reach only those hosts, and a Cross-Origin-Opener-Policy of `same-origin`, so no
other site's window keeps a handle on the page. The Vercel project builds this repo's root, on Node
24.

**The old app's leaving.** The app served here before the rebuild left a service worker on every
device that opened it. `test-page/public/sw.js` takes its place: when such a device opens the page,
it takes over at once, deletes every cache, unregisters itself and reloads the page, which then runs
with no worker. The page itself registers none.

## Run it

Node 24.

```
./standard.sh                  # the standards' keys and hosts at STANDARD, into standard/, built
./services.sh                  # host-next from services at SERVICES, into services/, for the tests
npm ci
npx playwright install chromium
npm run check                  # the types
npm test                       # node:test: getting in, the hold, the keys, the deploy settings, and
                               # the folders and the backup against host-next on loopback
npm run build                  # the test page, into test-page/dist/
npm run test:browser           # Chromium with a virtual passkey that gives a PRF secret
```
