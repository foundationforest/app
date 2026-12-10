# The Forest app, rebuilt: its inside

The Forest app and its connector, rebuilt as one product on one inside: screens for people, tools
for AIs. This folder holds the inside, a TypeScript library that runs in a browser and in Node, on
the standards' packages unchanged ([keys](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/keys/README.md)
and [hosts](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/hosts/README.md),
at the commit in `STANDARD`). The app at this repo's root keeps running, untouched, until a later
switch.

This is part 1: getting in, the keys, the folders and the backup. Later parts add checks, credits,
conversations, and how the connector connects.

## The model

- **A person has one seed:** 32 secret bytes, never stored and never sent anywhere, except locked
  inside a backup (Limits).
- **A profile is never made or removed.** For every label, such as `tutoring/tutor`, the seed already
  gives its profile id and its keys, always the same.
- **What starts and closes is the profile's folder:** its entries at its hosts. Starting it again
  gives the same folder id and the same profile id.
- **The seed does three jobs:** a profile entry, a proof, a backup. Everything else is done with an
  access key.

## Getting in

- **The seed is a passkey's secret:** its PRF output for the salt `forest-seed-v1`, the running app's
  own, so today's passkeys give today's seeds. The password manager gives it only after the device's
  unlock.
- **Where passkeys belong:** to `app.forest.foundation`, on that host and on any host under it, so a
  test address under it opens the same seed; anywhere else (a preview, localhost), to the page's own
  host.
- **Finding or making one:** where the browser can look quietly, a passkey this device holds answers,
  and with none a new one is made at once. Elsewhere the browser's sheet asks for any Forest
  passkey, on this device or on a phone through its QR code.
- **The 24 words:** the seed's 32 bytes in BIP39's English words, the same words the running app
  shows. Typed in, they give the seed back.
- **The hold:** after an unlock the seed stays in the page's memory for 15 minutes since the last
  action, or until the page closes. Then the passkey is asked again.

## The keys of a profile

| Key | Made from | What it does |
|---|---|---|
| Profile id | The seed and the label | Names the profile in a proof |
| Main key | The seed and the label | Signs the profile entry, nothing else. Its public key is the folder id |
| The app's key | The main key's secret, family `app` | Signs and opens everything else for the person's own devices |
| The spare | The main key's secret, family `handed` | The next key to hand out, to an AI app through the connector. Listed before anyone holds it, so handing it out writes nothing |
| Handed-out keys | The main key's secret, family `handed` | Each held by one AI app |
| Knock key | The main key's secret and a count | Lets others knock: tells the folder a conversation is there |
| Folder key | The main key's secret and a count | Locks the folder's locked entries |

- **Every access key has all four rights:** read, write, read conversations, write conversations.
  Access is all or nothing, per profile.
- **Access key ids are not random.** Each is the first 16 bytes of HKDF-SHA512 of the main key's
  secret with `forest-app/key/<family>/<start>/<count>`:
  - the family: `app`, or `handed`;
  - the start: when this life of the folder began;
  - the count: 1, 2, 3, in that family and life.
- So any device tells the app's key, the spare and handed-out keys apart, keeping nothing. And no
  id comes twice: each life has a new start.
- **Knock and folder key counts** are the standard's, from 1. The profile entry says the current
  ones.

## The folders

Each folder lives at its hosts: a list, from its profile entry, or from a setting
(`inside/config.ts`) for a folder not yet started. Nothing assumes ours.

**A profile's folder** (its label, such as `tutoring/tutor`):

| Path | What it holds |
|---|---|
| `profile` | The profile entry: hosts, label, start, knock key, folder key count, and keys (the app's key, the spare, handed-out keys, and every key ever ended) |

Later parts add what a profile shows.

**The Profiles folder** (the empty label): only the person's own keys open it.

| Path | What it holds |
|---|---|
| `profile` | Hosts, start, folder key count, and the app's key. No label, no knock key, no spare |
| `backup/<id>` | Locked: `{ seed }`, the seed of one backup passkey. The id is 16 random bytes in hex |

**A backup passkey's own Profiles folder** (the empty label of that passkey's seed):

| Path | What it holds |
|---|---|
| `profile` | As above |
| `seed` | Locked: `{ seed }`, the person's seed |

### Starting, closing, starting again

- **Start:** the first profile entry. It names the hosts, the label, a start (its own time), a knock
  key (on a profile's folder), the app's key and, except on the Profiles folder, the spare.
- **Close:** one profile entry that ends every key, stops knocks, drops the label and moves the
  start to now. Hosts then drop every other entry. It is smaller than the one before, so every host
  must take it.
- **Start again:** one profile entry with the label back, a new start, new keys and the next knock
  key. Every old key stays listed, ended, and every count only goes up, as the hosts' own update
  rules make sure. So a key handed out before the close writes nothing and opens nothing new.
- **Two devices:** before writing a profile entry, the app reads it from every host and merges what
  they hold with the standard's `mergeProfiles`. So two devices never undo each other.
- **Which profiles exist:** the app asks a host, label by label, whether it holds a folder with keys
  that have not ended.

## The backup

A backup is a second passkey.

1. Its own seed's Profiles folder holds the person's seed, in one locked entry, `seed`.
2. The person's Profiles folder lists it, in `backup/<id>`, so any device can show and remove
   backups.
3. **Adding one:** first the person's `backup/<id>`, then the backup's own folder. If that fails,
   `backup/<id>` is deleted again.
4. **Getting in with one:** its Profiles folder holds `seed`, so the app uses the seed inside. One
   step only: a seed found there is never followed again.
5. **Removing one:** the backup's own folder is closed, then `backup/<id>` is deleted.
6. Backup passkeys made by the running app open the same profiles here too.

## What a device keeps

Nothing secret, and in this part nothing at all. The seed is only ever in the page's memory, held
as above.

## Writing rules

- **One folder per request,** and one folder at a time: writes for two folders never run side by
  side.
- **Every entry goes to every host** the profile entry names, the profile entry first. What a host
  refused is sent again once. A busy host is waited on once.
- **Each entry is dated after the one it replaces,** so a slow clock never loses an edit.
- **A profile's folder gets only what it must show or hold.**
- **The Profiles folder is written as rarely as possible:** in this part, only for backups.

## Limits

- **A host's public feed shows the order entries arrive.** Writes close together for several of a
  person's folders can be guessed to be one person's. The app writes one folder at a time, but it
  adds no delay.
- **A backup means a locked copy of the seed rests at a host.** Whoever gets the backup passkey's
  secret gets the seed. Removing a backup takes nothing back from whoever read the copy before.
- **Any page on a host under `app.forest.foundation` can ask for the seed.** That name holds our own
  deploys only.
- **A host sees which folders one reader asks for, and when.** Asking which labels have a folder asks
  for several of a person's folders together.
- **If every host loses a folder's profile entry,** starting it again begins its knock and folder key
  counts at 1 again, so a key ended before could open what is locked from then on. Its key ids are
  still new.
- **A closed folder stays listed at its hosts for good:** its ended keys, about 230 bytes each, and
  when each ended.
- **No wiping of memory:** JavaScript cannot promise the seed's bytes are erased.
- **The standards' code was tested in Node only.** The test page is where it is seen working on
  phones.

## The test page

`test-page/` is one bare page for a phone, no design. It gets in with a passkey, shows the first of
the 24 words, makes the keys for a label and times each step, builds and checks a signed profile
entry and a locked entry in the page, and reads `GET /` of the hosts in the setting. It writes to no
host and keeps nothing.

## Run it

Node 24.

```
./standard.sh          # the standards at STANDARD, into standard/, built
npm ci
npm run check          # the types
npm test               # node:test: keys, words, hold, getting in
npm run build          # the test page, into test-page/dist/
npm run test:browser   # Chromium with a virtual passkey that gives a PRF secret
```
