# The Forest app

The Forest app and its connector, being rebuilt as one product on one inside. The connector is the
MCP server through which an AI app acts in a person's profiles, with an access key the person handed
it. The inside is a TypeScript library that runs in a browser and in Node, on the standards'
[keys](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/keys/README.md)
and [hosts](https://github.com/foundationforest/standards/blob/65e8c15fe8a9cee05f8cc8e4db67a8061d6f6afe/hosts/README.md)
packages, unchanged, at the commit in `STANDARD`. For now app.forest.foundation serves only a test
page.

This part builds getting in, the hold, and the keys of a profile. Later parts add the folders, the
backup, checks, credits, conversations and the connector.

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
  - `make` excludes every passkey the device knows, so a manager that keeps one refuses. A manager
    that gives no secret has its new passkey dropped.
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

## What a device keeps

The inside keeps nothing. The test page keeps the ids of the passkeys used on it, which are not
secret, so finding asks for those and making excludes them.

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

## The test page

`test-page/` is one bare page for a phone, no design, served at app.forest.foundation. Its first
line says that Forest is being rebuilt and that this is a test page. It finds, asks for or makes a
passkey, shows the first of the 24 words, makes the keys for a label and times each step, builds and
checks a signed profile entry and a locked entry in the page, and reads `GET /` of the hosts in
`test-page/hosts.ts`. It writes to no host.

On app.forest.foundation, where the passkeys are the real ones, making one takes a second tap within
10 seconds, so one stray tap never makes a second passkey.

Its deploy settings are in `vercel.json`: the build; a rewrite that serves the page at every path
without a dot, so old links land on it; and headers, among them a strict Content-Security-Policy
that lets the page reach only those hosts. The Vercel project builds this repo's root, on Node 24.

**The old app's leaving.** The app served here before the rebuild left a service worker on every
device that opened it. `test-page/public/sw.js` takes its place: when such a device opens the page,
it takes over at once, deletes every cache, unregisters itself and reloads the page, which then runs
with no worker. The page itself registers none.

## Run it

Node 24.

```
./standard.sh                  # the standards' keys and hosts at STANDARD, into standard/, built
npm ci
npx playwright install chromium
npm run check                  # the types
npm test                       # node:test: getting in, the hold, the keys, the deploy settings
npm run build                  # the test page, into test-page/dist/
npm run test:browser           # Chromium with a virtual passkey that gives a PRF secret
```
