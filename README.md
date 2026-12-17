# The Forest app

## In short

- **What:** One way to use Forest: it holds your seed and puts the layers in one place. Some screens are still being built. It has two faces on one inside: screens for you, at app.forest.foundation, and a connector (an MCP server), at mcp.forest.foundation, so the AI you already use can search, post and message for you.
- **The part you have to trust:** an app holds your seed, so it could do anything as you. Ours is open source and runs in your browser, so you trust what our server sends each time you open it. Your seed lives behind a passkey, and no server of ours ever sees it unlocked. Your seed, written as 24 words, opens in any other app.
- **If you lose your phone:** your password manager keeps the passkey, and usually copies it to your other devices. You can add a backup passkey in another one, and show your seed as 24 words to write down. Lose all of them and nobody can get your profiles back: no service holds your seed, so there is no reset.
- **Its services:** our host and our index. Using others is planned: today another index is a build setting, and the app cannot yet move a folder to another host.
- **Your AI:** gets its own key for each profile you share with it, and you can end it at any time. Which tools it may use is set in your AI app. The connector runs on a server of ours and works only with the keys you gave it, never your seed. It cannot give a handshake, since only your own key can, and it writes no review or report: what you say about another person, you say yourself.
- **Where things are:** this page is the map. The manual of the inside, long and exact, is
  [`inside/README.md`](inside/README.md); the screens, the pages and the connector each have
  a README of their own (Its folders).
- **On the test network:** some of this runs differently until the real launch. [The list](https://github.com/foundationforest/.github/blob/main/profile/README.md#on-the-test-network) says what, and what replaces it.
- **Try it:** open [app.forest.foundation](https://app.forest.foundation). The free face check is the way in.
- **Found a hole, or something unclear?** [Open an issue](https://github.com/foundationforest/app/issues/new/choose), or write to support@forest.foundation.

## What it is

The Forest app and its connector, one product on one inside. The connector is the
MCP server through which an AI app acts in a person's profiles, with an access key the person handed
it. app.forest.foundation shows the app's screens, a test page at `/test`, a bare page that connects
an AI app, at `/test/connect`, and a page that makes and times every proof on the device, at
`/test/proofs`.

## Its folders

| Folder | What it holds |
| --- | --- |
| [`inside/`](inside/README.md) | The inside: the library the screens and the connector share. Its README is the app's manual, from getting in to what a device keeps, with the Limits. |
| [`screens/`](screens/README.md) | The app a person uses, in React, drawn at the site's root. |
| [`test-page/`](test-page/README.md) | The pages app.forest.foundation serves: the root, which draws the screens, and three bare ones: the test page, the connect page and the proofs page. |
| [`connector/`](connector/README.md) | The connector, the MCP server an AI app uses. |
| `test/` | The tests, and the made-up test people ([`test/cast/`](test/cast/README.md)). |
| `standard.sh`, `services.sh`, `story.sh`, `cast.sh` | The scripts in Run it. |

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
                               # the verifier, with its own stand-ins, beside it, a face deleted
                               # taken off the folders and every folder closed, their state and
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
                               # the index's notice read, and each answer that is none; which AI
                               # apps a screen counts as connected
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
                               # (needs openssl), the app's screen asking the passkey as it
                               # opens, then showing the prompt as a quote with Copy beside it,
                               # Your AI listing it with Connect another AI, and
                               # a first profile made from it, morning emails turned on and off in the
                               # app's screens, against notify and the host there, the index
                               # asked there once the seed is held, Your AI and Connect your AI
                               # with Claude's own link opened in a new tab and what to press
                               # there, setup noticing an AI app connected in another tab,
                               # ChatGPT's steps and Another AI's address copied, Write to us copied and no mail
                               # link, Passkeys reading its backups on the first press of Add,
                               # the 24 words shown and hidden, and Add undone where the backup's
                               # folder has no credits, a face
                               # check and an ID check through the app's screens, each in a
                               # frame after its tick, the ID check paid in one, a reload at the
                               # root mid-check back at Get verified, the face deleted, taken
                               # off the folders, every folder closed, the passkey signalled
                               # gone and the device forgotten, Start's quiet look making a
                               # passkey where it finds none and offering one where it does,
                               # I already use Forest's window naming none and making nothing,
                               # a second Forest on a second tap, setup's back arrow to Start
                               # on a phone under the notice, Start again where the
                               # passkey in use is gone, face checks refused there
                               # while the ID check is not for sale, each sheet saying when it
                               # opens and, for sale, its button back, free face checks not
                               # open and the face card's waitlist, against a stand-in for
                               # notify's, with no waitlist, a bad address and a good one, its
                               # thanks kept after a reload, the shell's three places
                               # and a sheet that holds the focus, Search Forest one link on
                               # the mark's row, People in no screen and in no AI app's pick,
                               # Your checks and Get verified drawn from what the device
                               # remembers with only a press asking the passkey, a tab at an
                               # older setup step never sending a set-up person back into it,
                               # two people in the app's
                               # screens posting an offer with a photo, writing, each first
                               # message carrying its handshake by itself, no proof or report
                               # on the test network, the lock's button waiting while the
                               # passkey is asked, a review written, opened filled in and
                               # removed, Messages' filter kept through a conversation
                               # and back, and both checks and the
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
./cast.sh people|reviews|prove|close|status   # made-up test people on the live host,
                               # from a recipe and CAST_SECRET (test/cast/README.md)
./cast.sh greet                # the greeter: a test person writes once to each new market profile
                               # of a real person, with its handshake, then answers and reviews
                               # once (test/cast/README.md); a service of its own, from
                               # test/cast/Dockerfile
FOREST_SCREEN=phone npm run test:browser   # every context on a phone's screen
FOREST_BROWSER=webkit npm run test:browser # in WebKit, which has no virtual passkey: each step
                                           # that needs one fails, saying so. The fallback's
                                           # test passes there, cut and in time, and the
                                           # proofs page makes every run, on one thread, two
                                           # and four, though its table says "not told" for
                                           # each fetch, where the test asks Chromium's word
                                           # (5 of 31 passed in Playwright's WebKit 26.6)
```
