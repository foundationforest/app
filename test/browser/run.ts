// The inside and the test page in headless Chromium, through Playwright, with Chrome's virtual
// passkey authenticator, which gives a PRF secret. The pages are built with their own vite.config.ts
// and served from loopback as Vercel serves them (vercel.json: its rewrites and its headers, the CSP
// among them), the test page at /test; the harness is built beside them and served at /harness/. app.forest.foundation is
// mapped there and taken as a secure origin, so passkeys are made for it.
//
//   npm run test:browser
//
// 1. The key functions: a profile's keys and words made in Chromium are, byte for byte, those Node
//    makes for the same seeds; a profile entry and a locked entry made on one side check and open on
//    the other. Message bodies, by the shapes' check in the harness's bundle, are refused and read
//    in Chromium as in Node.
// 1b. A photo made ready as Post makes it (inside/photos.ts, readyPhoto), in the harness: a phone's
//    4,000 by 3,000 JPEG with Exif saying where it was taken comes out 1,600 by 1,200, a quarter of
//    its bytes or less, with no Exif and no place; the listing write's check (listingChange)
//    refuses it as picked, in words of its own, and takes it as made ready; a small WebP, refused
//    as picked, comes out a JPEG of the same size, which it takes.
// 1c. Start's look (look), from the harness at localhost, on a device with none: the browser's
//    window finds none and makes none; one made, as the next screen makes it, the look finds it.
// 2. The test page at app.forest.foundation/test, on a device with no passkey: the line under the two
//    buttons says none is in use and which to tap; I already use Forest, knowing none, opens the
//    browser's own window, and with none there the line says nothing happened, and nothing is made;
//    I'm new here makes one in one tap, named Forest, and the line says it is in use; the first
//    word; the keys for a label, each step timed; a profile entry and a locked entry built and
//    checked in the page; GET / of the host, answered here by a stand-in, as no request leaves this
//    machine.
// 3. Opened again: I already use Forest asks for the passkey this device knows, and gets it; I'm new
//    here is refused by the manager that keeps it, and the line says to tap I already use Forest.
// 4. The empty label, the Profiles folder: no profile id, no spare.
// 5. At localhost: its own relying party, so that passkey does not answer; one made there is named
//    Forest test and gives another seed.
// 6. Another browser with an empty passkey manager: none answers, nothing made. A passkey this
//    device knows, gone from its manager: the first tap on I already use Forest says it did not
//    answer, and the next opens the window for any Forest passkey, which gets in with another.
// 7. The root, and an old link at any depth, open the app at Start when no passkey is in use. The
//    connect page goes on only for a connector it lists, asking nothing of any other.
// 7b. Connecting, end to end, in a browser of its own with no route, so its preflights are really
//    sent: the connector (connector/) and the test host behind a TLS front on loopback, standing in
//    for https://mcp.forest.foundation and https://host.forest.foundation, the page at localhost,
//    and a stand-in AI app on loopback. A made-up link shows nothing and writes nothing; No goes
//    back to the AI app with access_denied; unlock, tick, Connect, and back at the AI app with a
//    code, which it redeems; End, on the page, and the AI app's next call answers 401. The
//    preflights for /connect and /end reach the connector, each before its POST. Then, People
//    listed among the started folders, the app's own screen for a sign-in offers the market profile
//    alone, the passkey asked as the screen opens, Not now right under them, and Not now goes back
//    with access_denied; connected there, the device remembers the AI app at once, its done state
//    shows a check, "Stand-in AI is connected", one line to paste it in a new chat and the one
//    prompt as a quote, no card, with Copy beside it, which copies it, and Back right under it opens
//    the AI app with a code in a new tab, this tab going home. Your AI, on a device that remembered none and holds no seed, asks
//    the passkey as it opens and lists it from the Profiles folder, with End, then one row, Connect
//    another AI, which opens the three ways as rows, Stand-in AI being neither Claude nor ChatGPT.
//    A browser that remembers a passkey that is gone, as an AI app's sign-in window may after an
//    earlier try: the screen asks any Forest passkey, never that one alone, and the profiles show.
//    Someone with no market profile sees "No profiles yet.";
//    Make your first profile starts one and comes back to the same sign-in, it ticked, and connects.
// 8. The hold, on the page's own clock: the first word asks nothing while the seed is held, and
//    asks the passkey again once 15 minutes pass.
// 9. With no passkey in use, a step pressed, of the first run or the other checks, shows the line
//    from the top, pointing at the two buttons, and no error; the ID check's, with nothing of it
//    kept, say so; nothing is asked or made.
// 10. The old app's leaving: on a device whose root the old app's worker holds, sw.js takes over,
//    deletes every cache, unregisters itself and reloads the page, which ends with no worker. The
//    page registers none.
// 11. A passkey made before the rebuild, its handle 16 bytes, on a device that kept the list #62
//    kept, of bare ids: the list is left out; I already use Forest gets that passkey, and the line
//    says it is from the old app and no longer works, and to tap I'm new here, which then makes one
//    in one tap. Nothing dropped.
// 12. The host's client, as the app has it, in Chromium, in a context of its own: a gift's reference
//    made, the same as Node makes, and its ticket redeemed at the test host on loopback
//    (test/host.ts), and one piece request built from that host's directory, so Privacy Pass and
//    its sjcl are seen to run in a browser.
// 13. The proofs page, at localhost: a run on one thread, one on two and one on up to four, each in
//    its worker, make each proof once and check it, each setup file fetched once a run from
//    /setups/, while the page's own thread stays free and a running row counts the seconds; a run
//    writes two lists of 10,000 lines and takes them in; the block it shows, every run side by side,
//    is what Copy copies.
// 14. The first run, on a device of its own, against the test verifier and host (test/verifier.ts,
//    test/host.ts) standing in for https://verifier.forest.foundation and
//    https://host.forest.foundation, the verifier taking the page's own origin alone: the verifier
//    read under its name, its face check's texts shown and no check opened till its line is ticked;
//    a face check opened, the check kept on the device and its page gone to; back on a fresh page,
//    its address with what Didit adds, the next step named and the passkey asked on the tap; step 2
//    refused while the check is kept; the check refused until it is done, with its code; finished,
//    what it gave back kept locked beside the check, and nothing in the browser's storage holding
//    the person's number, the signature, a fact or the ticket in the clear; step 2 refused again,
//    nothing replaced; across another fresh page, the gift redeemed and removed from what is kept;
//    finished again within the hour, the gift staying redeemed; the Profiles folder started with
//    it, the signature kept there, and the run ended, nothing kept; the balance and what the
//    verifier holds shown. A second check is refused, face_tries_used, and the signature the
//    verifier holds is kept instead. Then its credits: what the host sells, its rates and packs; the
//    smallest pack paid on Stripe's page, answered here, and back on the page; the stock bought,
//    the pack redeemed first, its size from what the Profiles folder holds, and not bought again
//    above half that size; a market profile its host asked to fund, its face proof made in the
//    worker and in its start's request, funded from the stock at its rates and started, its balance
//    shown, and started again giving it back with that proof; what the credits part keeps, one
//    locked text. Then listings, in a market profile
//    of the shapes' own started the same way: its fields the format's ask, in order, each with when it
//    applies where the format's when says; one posted with a
//    photo, funded from the stock, the photo sent as a file and read back by its hash; changed under
//    the same id; refused in the format's words with nothing sent; and removed. Then reviews and
//    reports: a buyer in Node starts a conversation with that seller and gives it a handshake; the
//    page reads it holding; a review, with the deal's listing, and a report
//    written carrying it, about the buyer by folder; listed, each fitting; the review removed, then
//    removed again with nothing written; a handshake given back; a conversation started from the
//    stock, where no handshake from the buyer holds, so a review there is refused, nothing written.
// 15. A check refused by Didit uses the free try; Forget this run says what is lost, then, pressed
//    again, clears it; a check asked for then is refused, face_tries_used, and the page says plainly
//    the verifier holds no face signature for this person.
// 16. At localhost, the run opens no check: the verifier sends no one back there, and the page says
//    why, keeping nothing.
// 17. The ID check, on a device of its own, against the same test verifier and its stand-in for
//    Stripe, whose page is answered here: nothing paid till step 1 is read, both lines ticked and a
//    country picked; every country listed, photo anywhere, strong where the verifier lists the
//    country, with a country's own tries; reading again keeps the way picked; paid on Stripe's page,
//    the seed held; back on a fresh page, the step in the clear and the payment and the choice
//    locked, paying again refused; the check opened, the passkey asked, the address left as the
//    page's own; finished: a face and an ID signature, a ticket, the price taken, the check under way
//    removed, and nothing of it in the browser's storage in the clear but the step; Cancel then
//    says the check ended its payment; keeping refused, NotStarted, with what to do, nothing
//    dropped; the gift redeemed, 100 credits; the Profiles folder started with it; the two
//    signatures kept, and nothing of the ID check kept.
// 18. The page closed after paying, before the check: opened again, the check opens on the payment
//    and the choice kept, the passkey asked, and passes.
// 19. After a first run, a check refused, id_unclear, says what to do and is dropped, its payment
//    kept with 2 tries, the line saying so; the next check opens on it and passes, with no face
//    signature; its signature kept before its gift, which is kept alone, then redeemed.
// 20. After a first run, a check passed at Didit: step 3 refused, no check opened, and Back to the
//    check's page goes to its own; its finish's answer lost, then, over an hour later,
//    session_used: the signatures the verifier holds kept, without their facts lists and the gift,
//    and then in the Profiles folder.
// 21. After a first run, a check asked for after its time is over, the verifier's clock moved past
//    it: check_ended, the page saying it ended, its price not taken, and that a new one starts with
//    a new payment, naming no time; the payment over and the check gone; Cancel releases its hold.
// 22. known_name, for a person counted before in Node who deleted their face: not final, the
//    payment held with 2 tries left.
// 23. Cancel releases a payment's hold and forgets the ID check; one never paid holds nothing,
//    not_paid, and is forgotten too; Forget this check says what is lost, then, pressed again,
//    clears it, the hold left to the verifier.
// 24. At localhost, no ID check is paid for: the verifier sends no one back there, and nothing is
//    kept.
// 25. A verified profile, at localhost, whose own verifier takes it: the first run through, then a
//    label whose folder is not started, which Make and Start say need credits; given them, started;
//    its proof made in the inside's worker, on the threads the rule gives this device, snarkjs's own
//    started from it, the verification setup fetched then, alone, and the proof kept in one write;
//    made again, nothing, with no worker started; read by its folder id in another browser, with no
//    passkey, and checked by the verifier's face key, a key the page trusts. With the mark found set,
//    another profile's proof made on one thread, and the mark stays.
// 25b. The fallback, from the harness, with no passkey, so WebKit runs it too: a run on several
//    threads given 200 ms for its first proof, in the inside's own worker, is cut, ended, and the
//    proof made again on one thread in the same call, the mark set; it checks. Then, with the
//    inside's own time, the run on several threads makes its proof on them.
// 26. People, two people each on a device of their own: each through the first run, the stock
//    bought, People started from it with its face proof in its start, and started again, given back;
//    one asks the other by their People folder id, with words and no name, as a face signature holds
//    none, no proof made, and a write then writes nothing; the other sees the ask, its words with no
//    mark, answers in the same conversation, and writes theirs, naming the first by profile id, once;
//    the first writes theirs, and each holds one about the other; the first removes theirs, a delete,
//    the other told nothing, and the first's old ask writes nothing back.
// 27. Morning emails, in the app's own screens, on a device through the first run, against the test
//    host and notify (test/notify.ts) standing in for https://host.forest.foundation and
//    https://notify.forest.foundation: You shows the Email row, ours being the service by default;
//    Turn on asks the passkey, and the app, holding the seed, asks the index (test/index.ts, standing
//    in for https://index.forest.foundation, its lists not signed yet) what it signed, its proofs on
//    them due; it waits for the link; the link's button pressed and the page back in view, it is on;
//    on a fresh page, You and Email show it on from what the device remembers; nothing in the
//    browser's storage holds the email or its secret; Turn off, and the service holds that secret no
//    more.
// 27a. Your AI, Connect your AI and Passkeys, in the app's own screens, on a device through the
//    first run: Your AI never read and the seed not held, the passkey asked as it opens, none
//    shown, no examples, and the ways as rows at once; Add to Claude opens Claude's own Add custom
//    connector link, Forest's name and the connector's address in it, in a new tab (answered here),
//    the app's tab left as it is, saying in two numbered lines what to press in Claude; Add to
//    ChatGPT opens its three steps and the address, and the back arrow comes back; Another AI, the
//    address, copied, and one line, no Claude Code. In setup, Connect your AI in its own look,
//    centred, "Ask your AI to" and the example big, rolling, only the back arrow to Start, and Skip
//    goes home, setup done; there, Add to Claude says the same two lines, and once another tab
//    remembers Claude connected, the screen says "Claude is connected" by itself, the ways and Skip
//    gone, and its one button, Next, goes home, setup done. About Forest's Write to us copies the support address, and no screen links a mail app.
//    Passkeys, the seed not held: Backup passkey with Add and no detail, whose
//    first press asks the passkey and shows None, making nothing; Show gives the 24 words and the
//    one line, Hide takes them off; Add makes a backup passkey and adds it, the host refusing its
//    folder's start for lack of credits and the stock funding it, its day shown, with Add another;
//    Remove, pressed twice, takes it off.
// 28. The app's own screens through a face check and an ID check, at setup's first step, the
//    stand-in for Didit's page at Didit's own origin: each check's consent in full, the face check's
//    under the app's own line that this is a test network, its tick empty
//    and its button working only once ticked, no passkey asked before Start's press; the face check
//    in a frame of the app's page, then the page reloaded at the root mid-check, which takes the
//    person to Get verified, where the face card says "Checking your result…" while the passkey is
//    asked once by itself and the check's answer waited for, then Verified; the ID check paid on the
//    verifier's own page in a frame and taken in another; while under way the device keeps the
//    check locked, and once kept, nothing of it but what its gift came to, locked, which opens with
//    the seed to that alone; both show Verified, no backup offered, no Delete your face in setup, and Continue
//    goes on to the first profiles. Out of setup, with People and a market profile started and
//    listed, Delete your face opens a sheet with the app's line that this closes the Forest above the
//    verifier's own text word for word, asking nothing; Delete my face asks the passkey, deletes it at
//    once, and nothing offers an undo; the face signature goes from the Profiles folder, the ID
//    check's stays, both folders are closed and the list is empty, the browser is told the passkey
//    is gone by its id and the app's relying party, the device keeps nothing of the face check, the
//    device is forgotten, and Start says once that the face is deleted. The same passkey, kept as a
//    browser that cannot drop it keeps it, gets in at Your first profiles with none started; the
//    browser's own call with what the app sent drops it from the authenticator, and Start finds none.
// 28a. The app's screens with the verifier's GET / saying the ID check is not for sale, as in the
//    test network: setup shows Face + ID dimmed, Not live yet, nothing to press; one
//    person's face check refused as a similar face, another's as too young, each
//    sheet saying in its quiet line that the ID check opens at the real launch, with no button for
//    it, Use my other passkey staying on the first, and Copy beside the support address, no mail
//    link. For sale, Face + ID and its button are back and the line gone.
// 28a1. Free face checks not open (`face.open` false): Get verified's Face card is Face alone with
//    the waitlist, its line, the field and Let me know, nothing asked; the notify service with no
//    waitlist leaves one line; a bad address one line under the field; a good one the thanks, kept
//    after a reload, and never the email.
// 28a2. Start, on a device of its own: one button and one quiet link, I already use Forest; with no
//    Forest passkey in the browser, the link's window finds none and makes none, its screen with
//    Use a saved passkey, the 24 words and Back; Start makes a new Forest from the same press, Get
//    verified. The remembered passkey removed from the authenticator: Take a selfie's Start gets no
//    answer, its line offers Start again, which forgets this device and shows Start. A new passkey
//    made, the device forgotten, and Start offers it quietly, makes nothing, and goes on at Get
//    verified.
// 28a2a. Start, where the password manager gives a new passkey's secret only to a press of its own
//    (Safari's): the passkey is made and kept by its id, the line says so, the one button reads Open
//    my passkey, and that press opens exactly it, in, with no second passkey made.
// 28a3. Setup's way out, on a phone with the notice's strip on top: Get verified, Your first
//    profiles and Connect your AI each have a back arrow at the top left, under the strip and covered
//    by nothing, which forgets this device and shows Start, with one short sheet first only where a
//    check is not finished. Start looks quietly, naming no passkey; none there, it makes one; one
//    there, it is picked; the window closed, nothing is made, the line says the next press makes a
//    new Forest, I already use Forest opens the browser's own window and one is picked, and the next
//    press does make one; a manager that keeps one the quiet look did not show refuses the first
//    make, which says so, and the next press makes one; with three Forest passkeys, I already use
//    Forest still names none, and one picked gets in.
// 28b. The app's shell: Home, Messages and You, the one shown marked as the current page; on You,
//    Appearance applied at once, kept and set again before the first paint, Auto keeping nothing;
//    Search Forest one link on the mark's row, nothing to type, the index's front opening in a new
//    tab and the app's tab left as it is; New profile's eight markets; a market's roles in a sheet
//    that holds the focus while open, closes on Escape, and gives the focus back to the tile that
//    opened it.
// 28b2. People is no market: with a list kept that names it, Home and Messages' chips show the
//    market profile alone, the rail no profile at all, and You no People and no connections.
// 28b3. A set-up person with no seed held opens Your checks from You: the plain Your checks as the
//    device remembers it, Face Verified, Face + ID dimmed and not live yet, only Back and Delete
//    your face to press, no word of credits, one mark and no second brand, nothing asked; a second tab left at the first
//    profiles follows the first tab's done, and its Continue writes no older step over it, so the
//    app opened again is home.
// 28b4. With no seed held, Home, Messages, You, Your checks and a profile each draw from what the
//    device remembers, never Start, asking nothing; the face card is its icon, Face, Free and Take a
//    selfie, no word of credits; Take a selfie and the tick ask nothing, and only Start's press asks
//    the passkey, once. Someone new at setup's first step gets Get verified the same way, Face + ID
//    not live yet, with no Continue, and on a laptop the mark and the name once, on its left.
// 28c. The app's screens for a profile, posting and Messages, two people each on a device of their
//    own, each profile started from the New profile screen: a seller posts an offer with a photo,
//    shown from memory as a blob: image; Home's card opens its profile; it opens filled in as Edit
//    offer, is saved and removed. A buyer writes, from the test page, with no handshake; Messages
//    counts it, then not once it is read; on the test network there is no + (screens/hidden.ts); the
//    seller answers twice, the first message carrying the seller's handshake by itself and the
//    second none, as the test page reads them, and no screen says so; the buyer's Messages,
//    reloaded, is the lock's cue alone, and opened from Home by a press on Messages asks the
//    passkey at once, the cue's button off with its words and no mark while the passkey's window is
//    up; then the conversation, with Review, as the seller's handshake holds, and no proof or
//    handshake shown; the buyer answers, giving theirs. The seller's conversation, reloaded, is the
//    same cue. The seller's review starts with no score and cannot be posted till one is set, has no
//    Report under it, carries the buyer's handshake, as the test page lists it, then opens filled
//    in and is removed; the report's address opens the review, and Written by you lists none; the
//    buyer's page shows the check they hold, Review and Tell Forest, a sheet with the address and
//    the line naming it, and no mail link, and no Report. Back from that page and the conversation is
//    Messages at All, the filter the seller was on; a chip picked is carried through both and back,
//    and the Messages tab opens on All. With proofs and
//    reports shown, as at the real launch, a proof of a first name is sent and checked by itself
//    for the other, and a report sent, listed with Tell Forest and removed, in their place. On a
//    phone from the start, New offer's Post stays in view at its foot, scrolled or not.
// 29. The test page in frames, as the screens can take a check and a payment without leaving the
//    app's page: the face check in a frame, a stand-in for Didit's page at Didit's own origin saying
//    it is ready and then that the person is through, which closes the frame; the ID check paid on
//    the verifier's own payment page in a frame (its real `/id/pay`, with a stand-in for Stripe's
//    script), a `payment_done` the app's page posts itself ignored and the verifier's heard, then
//    the check taken in a frame; and a check's page at an origin the CSP does not frame, which never
//    answers, so after its time the person goes to it by the door.
// 30. The notice on top of every screen, the index's answer held by a route: Start draws and its
//    button works before the index answers; then the words show as text, never markup, full width
//    at the top, from one read a page load; a reload shows the words kept for the session at once;
//    in the shell, at 1280 and 390 wide, the shell fills what the strip leaves, the tabs whole, the
//    page not scrolling; the index setting none takes the strip off, from the session too.
// Throughout, the pages send no request but GETs, but the first run's, its credits', the ID check's,
// the verified profile's, the listings', People's and the reviews and reports' to the verifier and
// the host (and a listing's photo, put as a file), 28c's screens' to the host (and its photo),
// morning emails' to the host and the notify
// service, 27a's backup and its pieces to the host, and the screens' checks' to the verifier and
// the host, nothing leaves this machine (the index the screens ask stands in on loopback too, and Claude's page 27a
// opens is answered by its own route), and the CSP refuses
// nothing but 29's frame it is meant to refuse, in the workers either; the client's own context, 12, posts to the test host on loopback
// alone, and 7b's browser reaches loopback alone. Chromium is started without the proxy the
// environment may name.
//
// Two settings, for a run by hand, not in CI: FOREST_SCREEN=phone gives every context a phone's
// screen (390 by 844, touch, mobile), and FOREST_BROWSER=webkit runs the same tests in WebKit,
// where the page's own names are answered from loopback by the routes, as Chromium's flags do here,
// and the blob: URLs snarkjs starts its threads from, which only WebKit routes, go on. WebKit has
// no virtual passkey authenticator, so each step that needs a passkey fails, saying so.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto'
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { type Server, createServer, request as httpRequest } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed } from '@foundationforest/keys'
import { base58, base64urlnopad as b64u } from '@scure/base'
import { type Browser, type BrowserContext, type BrowserContextOptions, type CDPSession, type Page, chromium, webkit } from 'playwright'
import { build } from 'vite'

import { serve as serveConnector } from '../../connector/http.ts'
import { type Connector, createConnector } from '../../connector/server.ts'
import { keysOf, signRequest } from '../../connector/tokens.ts'
import * as client from '../../host/client.ts'
import { openOnDevice } from '../../inside/device.ts'
import { HOLD_MS } from '../../inside/hold.ts'
import { withProver } from '../../inside/proving.ts'
import { shows } from '../../screens/hidden.ts'
import { FIRST_PROMPT } from '../../screens/prompt.ts'
import {
  FIRST_PROOF,
  type SetupUrls,
  type VerifierSignature,
  connectionPath,
  deleteFace,
  feedbackId,
  fileOf,
  finishIdCheck,
  giveHandshake,
  isClosed,
  keptSignatures,
  listingFields,
  openIdCheck,
  payIdCheck,
  readConversations,
  readFolderAt,
  readStarted,
  readVerifier,
  startConversation,
  startFolder,
  writeStarted,
} from '../../inside/index.ts'
import { CONNECTORS } from '../../test-page/connectors.ts'
import { HOSTS, INDEX, NOTIFY, VERIFIER } from '../../test-page/hosts.ts'
import { readEmail } from '../../inside/notify.ts'
import { type Pushes, type Stripe, startHosts, startStripe } from '../host.ts'
import { startIndex } from '../index.ts'
import { startNotify } from '../notify.ts'
import { exifWithPlace, jpegOf, withBlocks } from '../photo-bytes.ts'
import { ID_CHECK_FOR_MS, type Verifier, doc, startVerifier, verifierSecret } from '../verifier.ts'
import type { Credits, Person, Photos, Proving, Shared, Start } from './harness.ts'
import { bodies, entriesChecked, entriesMade, summary } from './shared.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = join(here, '..', '..')
const out = join(here, 'out')

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

/** The page's deploy settings (vercel.json): its rewrite and its headers. */
const DEPLOY = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as {
  rewrites: Array<{ source: string; destination: string }>
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
}
/** A path matches a vercel.json source. Vercel reads sources with path-to-regexp; for the plain paths and the groups vercel.json has, a RegExp reads them the same. */
const matches = (source: string, path: string) => new RegExp(`^${source}$`).test(path)

/** The old app's worker, as this test plays it: like vite-plugin-pwa's, it takes over at once, keeps caches of its own and answers the page's loads. */
const OLD_WORKER = `
self.addEventListener('install', (event) => { self.skipWaiting(); event.waitUntil(Promise.all(['shell', 'workbox-precache-v2'].map(async (name) => (await caches.open(name)).put('/kept', new Response(name))))) })
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => { if (event.request.mode === 'navigate') event.respondWith(fetch(event.request)) })
`
/** While true, /sw.js is the old app's worker. */
let oldApp = false

/** The built pages, as Vercel serves them, and the harness at /harness/. */
function serve(): Promise<Server> {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    if (oldApp && path === '/sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(OLD_WORKER)
      return
    }
    const harness = path.startsWith('/harness/')
    const at = (p: string) => (harness ? join(out, p) : join(out, 'page', p))
    let file = at(path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    const rewrite = harness ? undefined : DEPLOY.rewrites.find((r) => matches(r.source, path))
    if (!existsSync(file) && rewrite) file = at(rewrite.destination)
    if (!file.startsWith(out) || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    const headers = harness ? [] : DEPLOY.headers.filter((h) => matches(h.source, path)).flatMap((h) => h.headers)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...Object.fromEntries(headers.map((h) => [h.key, h.value])) })
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

/** The engine, Chromium unless FOREST_BROWSER is webkit. */
const ENGINE = process.env.FOREST_BROWSER === 'webkit' ? 'webkit' : 'chromium'
/** Every context's screen: a phone's where FOREST_SCREEN is phone, else Playwright's own. */
const SCREEN: BrowserContextOptions = process.env.FOREST_SCREEN === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {}
/** In WebKit, which has no virtual passkey authenticator: each call to it fails, naming why. */
const NO_PASSKEYS = { send: async () => { throw new Error('this step needs a passkey, from Chromium’s virtual authenticator: WebKit has none') }, on: () => undefined } as unknown as CDPSession

/** A browser context with a virtual passkey authenticator on its page, empty. */
type Device = { context: BrowserContext; page: Page; cdp: CDPSession; authenticator: string; made: number; asked: number }

let server: Server
let browser: Browser
let port: number
let device: Device
const at = (host: string, path: string) => `http://${host}:${port}${path}`
/** Every request the pages sent, as its method and URL. */
const sent: string[] = []
/** Every request the CSP refused. */
const refused: string[] = []
const HOST = HOSTS[0]!
const ABOUT = 'A Forest host: a stand-in for GET / in the browser test.'
/** The app's own line before the face check. */
const TEST_NETWORK = 'This is a test network. Your face and its signature are deleted before the real launch.'
/** Origins a service on loopback stands in for, while a test runs it: each answered from there, so nothing leaves this machine. */
const standIns = new Map<string, string>()
/** The test verifier's check page, which the first run and the ID check go to, answered here. */
const CHECK_PAGE = 'https://verify.example'
/** The test verifier's stand-in for Stripe's own page, which the ID check pays on, answered here. */
const ID_STRIPE_PAGE = 'https://checkout.stripe.example'
/** Didit's own origin, which a check's page is framed from: answered here by DIDIT_PAGE. */
const DIDIT = 'https://verify.didit.me'
/**
 * A stand-in for Didit's page in a frame: it says it is ready, and, on its button, that the person
 * is through, each posted to the page around it as Didit's page posts them (Didit's docs, InContext
 * iframe).
 */
const DIDIT_PAGE = `<!doctype html><button id="through">Done</button><script>
parent.postMessage({ type: 'didit:ready', data: {}, timestamp: Date.now() }, '*')
document.getElementById('through').onclick = () => parent.postMessage({ type: 'didit:completed', data: { status: 'Approved' }, timestamp: Date.now() }, '*')
</script>`
/** Stripe's scripts' origin, which the verifier's payment page loads Stripe's script from: answered here by STRIPE_SCRIPT. */
const STRIPE_JS = 'https://js.stripe.com'
/** A stand-in for Stripe's script: its embedded form a frame of its own and a button that pays, which calls `onComplete` as Stripe's form does once paid. */
const STRIPE_SCRIPT = `window.Stripe = () => ({
  createEmbeddedCheckoutPage: async ({ onComplete }) => ({
    mount(at) {
      const pay = Object.assign(document.createElement('button'), { id: 'pay', textContent: 'Pay', onclick: onComplete })
      document.querySelector(at).append(document.createElement('iframe'), pay)
    },
  }),
})`
/** Stripe's page for a pack, answered here by its stand-in while a test runs one: paid, and sent back where the payment says. */
const STRIPE_PAGE = 'https://checkout.stripe.com'
let stripePages: Stripe | undefined
/** What the stand-in verifier answered to each POST, by its path. */
const answered: { path: string; body: string }[] = []

/** A device in `on`, its every request answered by the routes below unless `routed` is false, as a browser of its own with no route needs. */
async function newDevice(on: Browser = browser, routed = true, options: BrowserContextOptions = {}): Promise<Device> {
  const context = await on.newContext({ ...SCREEN, ...options })
  await context.exposeBinding('refusedByCsp', (_source, what: string) => void refused.push(what))
  await context.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => void (globalThis as unknown as { refusedByCsp: (w: string) => void }).refusedByCsp(`${e.violatedDirective} ${e.blockedURI}`)),
  )
  if (routed) await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    // WebKit routes the blob: URLs snarkjs starts its threads from, which Chromium never does. They
    // are the page's own bytes and never leave the device, so they go on: aborted, as #90's run was,
    // no thread starts and no proof on several threads ever comes.
    if (url.protocol === 'blob:') return route.continue()
    sent.push(`${request.method()} ${url.origin}${url.pathname}`)
    const standIn = standIns.get(url.origin)
    if (standIn) {
      const response = await route.fetch({ url: `${standIn}${url.pathname}${url.search}` })
      const body = await response.body()
      if (url.origin === VERIFIER && request.method() === 'POST') answered.push({ path: url.pathname, body: body.toString() })
      return route.fulfill({ response, body })
    }
    if (url.origin === CHECK_PAGE) return route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: "<p>The check's page.</p>" })
    if (url.origin === ID_STRIPE_PAGE) return route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: "<p>Stripe's page.</p>" })
    if (url.origin === DIDIT) return route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: DIDIT_PAGE })
    if (url.origin === STRIPE_JS) return route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: STRIPE_SCRIPT })
    const session = url.origin === STRIPE_PAGE ? stripePages?.sessions.get(url.pathname.split('/').at(-1)!) : undefined
    if (session) {
      stripePages!.pay(session.id)
      return route.fulfill({ status: 303, headers: { location: session.success_url } })
    }
    if (url.origin === HOST && url.pathname === '/' && request.method() === 'GET') {
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }, body: `${ABOUT}\n` })
    }
    // WebKit has no flag to map a name: the page's own port is answered from loopback, whatever its name.
    if (url.port === String(port)) return ENGINE === 'webkit' ? route.fulfill({ response: await route.fetch({ url: `http://127.0.0.1:${port}${url.pathname}${url.search}` }) }) : route.continue()
    return route.abort()
  })
  const page = await context.newPage()
  if (ENGINE === 'webkit') return { context, page, cdp: NO_PASSKEYS, authenticator: '', made: 0, asked: 0 }
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable', { enableUI: false })
  const { authenticatorId: authenticator } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true },
  })
  const d: Device = { context, page, cdp, authenticator, made: 0, asked: 0 }
  cdp.on('WebAuthn.credentialAdded', () => void d.made++)
  cdp.on('WebAuthn.credentialAsserted', () => void d.asked++)
  return d
}

/** The environment without its proxy: Chromium takes one from it, whatever its flags say. */
const NO_PROXY_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(https?|all|no)_proxy$/i.test(k))) as Record<string, string>

/** Chromium with no proxy, resolving the names `rules` map and loopback, and no other. */
function launch(rules: string[], args: string[] = []): Promise<Browser> {
  if (ENGINE === 'webkit') return webkit.launch({ env: NO_PROXY_ENV })
  const resolved = `--host-resolver-rules=${[...rules, 'MAP localhost 127.0.0.1', 'EXCLUDE 127.0.0.1', 'MAP * ~NOTFOUND'].join(', ')}`
  return chromium.launch({ channel: 'chromium', args: ['--no-proxy-server', resolved, ...args], env: NO_PROXY_ENV })
}

before(async () => {
  await build({ configFile: join(root, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(out, 'page'), emptyOutDir: true } })
  await build({ configFile: false, root: here, base: './', logLevel: 'warn', build: { outDir: join(out, 'harness'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: join(here, 'harness.html') } }, worker: { format: 'es' } })
  server = await serve()
  port = (server.address() as AddressInfo).port
  // No proxy, and no name resolved but the page's own, so the browser reaches nothing off this
  // machine, not even by connecting ahead to a page it is sent to, which no route sees.
  browser = await launch(['MAP app.forest.foundation 127.0.0.1'], [`--unsafely-treat-insecure-origin-as-secure=http://app.forest.foundation:${port}`])
  device = await newDevice()
})

after(async () => {
  await browser?.close()
  server?.closeAllConnections()
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)))
})

/** The passkeys a device's virtual authenticator holds: the relying party each was made for, and its name. */
const passkeys = async (d: Device = device) =>
  (await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.authenticator })).credentials.map((c) => ({ rpId: c.rpId, name: c.userName, shown: c.userDisplayName }))

/** A button pressed on the test page, and the lines it shows once done; an error or a failed check fails the test unless `failing`. */
async function press(button: string, output: string, { failing = false, page = device.page }: { failing?: boolean; page?: Page } = {}): Promise<string[]> {
  await page.evaluate((id) => void (document.getElementById(id)!.textContent = ''), output)
  await page.click(`#${button}`)
  await page.waitForFunction((id) => {
    const text = document.getElementById(id)!.textContent
    return text !== '' && text !== '…'
  }, output)
  const lines = (await page.textContent(`#${output}`))!.split('\n')
  if (!failing) assert.ok(!lines.some((l) => l.startsWith('ERROR') || l.endsWith('FAILED')), lines.join('\n'))
  return lines
}

const lineOf = (lines: string[], start: string) => lines.find((l) => l.startsWith(start))?.slice(start.length)

/**
 * That the region named `region` draws `text` word for word, as the screens draw a verifier's text
 * (screens/pages/verify/CheckText.tsx): one line, one paragraph; several, a paragraph each, and a
 * line of several sentences its words up to the first full stop as its label, apart, then the rest.
 */
async function drawsWordForWord(page: Page, region: string, text: string): Promise<void> {
  const drawn = await page
    .getByRole('region', { name: region })
    .locator('p')
    .evaluateAll((ps) => ps.map((p) => {
      const label = p.querySelector('strong')?.textContent ?? null
      return [label, (p.textContent ?? '').slice(label?.length ?? 0)]
    }))
  const lines = text.split('\n').filter((l) => l.trim())
  const rows = lines.map((l) => {
    const at = l.indexOf('. ')
    return at < 0 || !l.slice(at + 2).trim() ? [null, l] : [l.slice(0, at), l.slice(at + 2)]
  })
  assert.deepEqual(drawn, lines.length > 1 ? rows : [[null, text]], `${region}: the verifier's text, word for word`)
}

/** The test page at `host`, opened afresh at `path`: what it says of the browser. */
async function open(host: string, page: Page = device.page, path = '/test'): Promise<string[]> {
  await page.goto(at(host, path))
  await page.waitForFunction(() => document.getElementById('about')!.textContent !== '')
  return (await page.textContent('#about'))!.split('\n')
}

/** The two lines under the two buttons: where the person stands, and the inside's error name and code. */
const stood = async (page: Page = device.page) => [await page.textContent('#stand'), await page.textContent('#stand-detail')]

/** The line with no passkey in use; a step pressed then shows it, pointing at the buttons. */
const NONE = "No passkey in use yet. Tap I already use Forest if you have a Forest passkey. If not, tap I'm new here."
const NONE_STEP = `${NONE} Both buttons are at the top of this page.`
const NOTHING = "Nothing happened: the window closed with no passkey. Try again. If you have no Forest passkey yet, tap I'm new here."
const ANY = "the browser's own window, for any Forest passkey"
/** The passkey a try's lines name, as the line under the buttons names it. */
const named = (lines: string[]) => `Your main passkey (${lineOf(lines, 'passkey id: ')!.split(',')[0]})`
const inUse = (lines: string[]) => `${named(lines)} is in use.`

test('the key functions in Chromium make what Node makes, entries made on one side check on the other, and message bodies are refused and read alike', async () => {
  const { page } = device
  await page.goto(at('localhost', '/harness/harness.html'))
  await page.waitForFunction(() => document.title === 'ready')
  const inPage = <K extends keyof Shared>(name: K, ...args: Parameters<Shared[K]>) =>
    page.evaluate(([name, args]) => (globalThis as unknown as { shared: Record<string, (...a: unknown[]) => unknown> }).shared[name]!(...args), [name, args] as const) as ReturnType<Shared[K]>
  const seeds = ['000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')]
  for (const seed of seeds) {
    for (const label of ['tutoring/tutor', '', 'Tutoring/Tutor']) {
      const start = Date.now()
      assert.deepEqual(await inPage('summary', seed, label, start), await summary(seed, label, start), `${label || 'the empty label'}`)
    }
    const start = Date.now()
    const want = { signed: true, counting: ['profile', 'test/locked'], opened: true }
    assert.deepEqual(await entriesChecked(seed, 'tutoring/tutor', start, await inPage('entriesMade', seed, 'tutoring/tutor', start)), want, 'made in Chromium, checked in Node')
    assert.deepEqual(await inPage('entriesChecked', seed, 'tutoring/tutor', start, await entriesMade(seed, 'tutoring/tutor', start)), want, 'made in Node, checked in Chromium')
  }
  const pinned = await inPage('summary', seeds[0]!, 'tutoring/tutor', 1765400000000)
  assert.equal(pinned.folder, '8mX1jDhDDehQHZKE1Ar5iBC19f4rJbGYiqadSaZPq34n')
  assert.equal(pinned.app.id, '781cd8d8b7fd50ebe5e7bb7db807e6ac')
  assert.equal(pinned.spare?.id, '281a7b91d41739a51d6ee560bfa49efe')
  assert.deepEqual(pinned.whose, { '781cd8d8b7fd50ebe5e7bb7db807e6ac': { family: 'app', count: 1 }, '281a7b91d41739a51d6ee560bfa49efe': { family: 'handed', count: 1 } })

  // The shapes' check, built into the harness's bundle, runs in Chromium as in Node.
  const time = Date.now()
  const inNode = await bodies(seeds[0]!, time)
  assert.deepEqual(await inPage('bodies', seeds[0]!, time), inNode)
  assert.deepEqual(
    inNode.sent.map((why) => why === null),
    [true, false, false, false, false, false],
    'only the body of every field fits',
  )
  assert.deepEqual(
    inNode.read.map((r) => r.skipped),
    [[], ['mood', 'connect'], ['place']],
  )
  assert.deepEqual(
    [Object.keys(inNode.read[0]!.shown), Object.keys(inNode.read[0]!.unchecked)],
    [
      ['text', 'place', 'listing'],
      ['handshake', 'connect', 'factsProof', 'verificationProof'],
    ],
  )
  assert.deepEqual(inNode.read[2], { shown: { listing: { folder: inNode.read[0]!.shown.listing!.folder, id: 'maths-1' } }, unchecked: {}, skipped: ['place'] })
})

test('a photo is made ready in the browser before it is posted: its long side at most 1,600 pixels, a JPEG, with nothing of the file kept beside the picture, the place it was taken among it; the listing write refuses it as picked and takes it as made ready; a WebP becomes a JPEG', async () => {
  const { page } = device
  await page.goto(at('localhost', '/harness/harness.html'))
  await page.waitForFunction(() => document.title === 'ready')
  const smaller = (width: number, height: number, type: 'image/jpeg' | 'image/webp') =>
    page.evaluate(([w, h, t]) => (globalThis as unknown as { photos: Photos }).photos.smaller(w, h, t), [width, height, type] as const)

  // As a phone's camera gives it: 4,000 by 3,000, several MB, with where it was taken.
  const phone = await smaller(4000, 3000, 'image/jpeg')
  assert.ok(phone.placeBefore, 'the place was in the photo picked')
  assert.equal(phone.writeAsPicked, 'PhotoRefused: This photo cannot go in a public listing: it still carries more than the picture: Exif, with where it was taken. Nothing was sent or paid.', 'refused as picked, in words of its own')
  assert.deepEqual([phone.width, phone.height, phone.type, phone.exif, phone.place, phone.writeAsReady], [1600, 1200, 'image/jpeg', false, false, null])
  assert.ok(phone.after < phone.before / 4, `${phone.before} bytes made ${phone.after}`)

  // A small WebP, which the host does not take: a JPEG of the same size, never made larger.
  const webp = await smaller(800, 600, 'image/webp')
  assert.equal(webp.writeAsPicked, 'PhotoRefused: This photo cannot go in a public listing: it is image/webp, and a listing’s photo is a JPEG or a PNG. Nothing was sent or paid.')
  assert.deepEqual([webp.width, webp.height, webp.type, webp.writeAsReady], [800, 600, 'image/jpeg', null])
})

test("Start's look, on a device with none: the browser's window finds none and makes none; one made by the next press, the look finds that one", async () => {
  const other = await newDevice()
  try {
    await other.page.goto(at('localhost', '/harness/harness.html'))
    await other.page.waitForFunction(() => document.title === 'ready')
    // Playwright's evaluate runs as a press, which Chrome counts as the person's.
    const look = () => other.page.evaluate(() => (globalThis as unknown as { start: Start }).start.look())
    assert.deepEqual(await look(), { error: 'NoAnswer' })
    assert.deepEqual([other.made, other.asked], [0, 0])
    const made = await other.page.evaluate(() => (globalThis as unknown as { start: Start }).start.make())
    assert.equal(other.made, 1)
    assert.deepEqual(await look(), { seed: made.seed })
    assert.equal(other.made, 1, 'nothing made by the look')
  } finally {
    await other.context.close()
  }
})

/** What the first passkey gave, to compare with later visits. */
let first: { word: string; folder: string }

test("the test page at app.forest.foundation, on a device with none: the line says which button to tap; I already use Forest gets none and makes nothing; I'm new here makes one in one tap, named Forest", async () => {
  const about = await open('app.forest.foundation')
  assert.equal(await device.page.textContent('h1'), 'Forest is being rebuilt. This is a test page.')
  for (const line of ['relying party: app.forest.foundation', 'a new passkey is named: Forest', 'passkeys work here: true', 'passkeys this device knows: 0']) assert.ok(about.includes(line), `${line}\n${about.join('\n')}`)
  assert.deepEqual(await device.page.$$eval('h2', (hs) => hs.map((h) => h.textContent)), ['Your passkey', 'First run', 'ID check', 'Credits', 'A verified profile', 'Listings', 'People', 'Reviews and reports', 'Other checks'], 'the order to do things')
  assert.deepEqual(await stood(), [NONE, ''])

  const none = await press('in-use', 'passkey')
  assert.ok(none.includes(ANY), none.join('\n'))
  assert.match(lineOf(none, 'ask stopped after ')!, /ms$/)
  assert.deepEqual(await stood(), [NOTHING, 'NoAnswer'])
  assert.equal(device.made, 0, 'asking made nothing')

  const made = await press('new-here', 'passkey')
  assert.equal(device.made, 1, 'one tap made one')
  assert.ok(made.includes('made a new passkey, named Forest'), made.join('\n'))
  assert.ok(made.includes('its secret is 32 bytes: ok'))
  assert.match(lineOf(made, 'passkey id: ')!, /, kind: main$/)
  assert.match(lineOf(made, 'unlock: nothing read took ')!, /ms$/, 'a main passkey opens with nothing read')
  assert.deepEqual(await passkeys(), [{ rpId: 'app.forest.foundation', name: 'Forest', shown: 'Forest' }])
  assert.deepEqual(await stood(), [inUse(made), ''])

  const asked = device.asked
  const word = lineOf(await press('word', 'first-word'), 'first word: ')!
  assert.match(word, /^[a-z]+$/)
  assert.equal(device.asked, asked, 'the seed was held: nothing asked')

  const keys = await press('keys', 'keys-out')
  for (const step of ['profile id', 'main key', 'folder id', "the app's key", 'the spare key', 'knock key 1', 'folder key 1']) {
    assert.match(lineOf(keys, `${step} took `) ?? '', /^[\d.]+ ms$/, `${step} is timed`)
  }
  assert.equal(lineOf(keys, 'label: '), 'test/next')
  const folder = lineOf(keys, 'folder id: ')!
  assert.match(lineOf(keys, "the app's key id: ")!, /^[0-9a-f]{32}$/)
  assert.match(lineOf(keys, "the spare's key id: ")!, /^[0-9a-f]{32}$/)
  assert.notEqual(lineOf(keys, "the app's key id: "), lineOf(keys, "the spare's key id: "))

  const entries = await press('entries', 'entries-out')
  for (const ok of ['its signature checks: ok', 'the note holds folder key 1: ok', 'both entries count: ok', 'it opens to what was locked: ok']) assert.ok(entries.includes(ok), `${ok}\n${entries.join('\n')}`)
  assert.match(lineOf(entries, 'profile entry: ')!, /, 2 keys listed$/)
  assert.match(lineOf(entries, 'sign the profile entry (main key) took ')!, /ms$/)

  const host = await press('host', 'host-out')
  assert.ok(host.includes(`200: ${ABOUT}`), host.join('\n'))
  first = { word, folder }
})

test("opened again, I already use Forest asks for the passkey this device knows and gets it; I'm new here is refused, the line says to use the one it has, and nothing is made", async () => {
  const about = await open('app.forest.foundation')
  assert.ok(about.includes('passkeys this device knows: 1'), about.join('\n'))
  assert.deepEqual(await stood(), [NONE, ''])
  const made = device.made
  const found = await press('in-use', 'passkey')
  assert.ok(found.includes('asks for the 1 passkey this device knows'), found.join('\n'))
  assert.ok(found.includes('a passkey answered'), found.join('\n'))
  assert.deepEqual(await stood(), [inUse(found), ''])
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)

  await press('new-here', 'passkey')
  assert.deepEqual(await stood(), [`This password manager already keeps your Forest passkey. Tap I already use Forest to use it. ${named(found)} is still in use.`, 'SameManager'])
  assert.equal(device.made, made)
  assert.equal((await passkeys()).length, 1)
})

test('the empty label is the Profiles folder: no profile id, no spare, no knock key', async () => {
  await device.page.fill('#label', '')
  const keys = await press('keys', 'keys-out')
  assert.equal(lineOf(keys, 'profile id: '), 'none, for the empty label')
  assert.equal(lineOf(keys, "the spare's key id: "), 'none, for the empty label')
  assert.equal(lineOf(keys, 'profile id took '), undefined, 'no profile id asked for')
  assert.equal(lineOf(keys, 'knock key 1 took '), undefined)
  const entries = await press('entries', 'entries-out')
  assert.match(lineOf(entries, 'profile entry: ')!, /, 1 key listed$/)
  assert.ok(entries.includes('it opens to what was locked: ok'), entries.join('\n'))
})

test('anywhere else the page has passkeys of its own: that one does not answer, and a new one is named Forest test and gives another seed', async () => {
  const about = await open('localhost')
  assert.ok(about.includes('relying party: localhost'))
  assert.ok(about.includes('a new passkey is named: Forest test'))
  assert.ok(about.includes('passkeys this device knows: 0'), 'what a device knows is kept per host')
  const made = device.made
  assert.ok((await press('in-use', 'passkey')).includes(ANY))
  assert.deepEqual(await stood(), [NOTHING, 'NoAnswer'])
  assert.equal(device.made, made, 'asking made nothing')
  const there = await press('new-here', 'passkey')
  assert.ok(there.includes('made a new passkey, named Forest test'), there.join('\n'))
  assert.deepEqual((await passkeys()).find((p) => p.rpId === 'localhost'), { rpId: 'localhost', name: 'Forest test', shown: 'Forest test' })
  assert.notEqual(lineOf(await press('keys', 'keys-out'), 'folder id: '), first.folder)
})

test('another browser, its passkey manager empty, as a private window is: none answers, nothing made', async () => {
  const other = await newDevice()
  try {
    await open('app.forest.foundation', other.page)
    await press('in-use', 'passkey', { page: other.page })
    assert.deepEqual(await stood(other.page), [NOTHING, 'NoAnswer'])
    assert.equal(other.made, 0)
    assert.deepEqual(await passkeys(other), [])
  } finally {
    await other.context.close()
  }
})

test('a passkey this device knows, gone from its password manager: the first tap says it did not answer; the next asks for any Forest passkey, and another gets in', async () => {
  const d = await newDevice()
  try {
    await open('app.forest.foundation', d.page)
    const gone = await press('new-here', 'passkey', { page: d.page })
    // Another passkey in the same manager, made while the device kept no list; then the list holds the first alone, and the first is removed.
    const list = await d.page.evaluate(() => localStorage.getItem('forest-test/passkeys'))
    await d.page.evaluate(() => localStorage.removeItem('forest-test/passkeys'))
    await open('app.forest.foundation', d.page)
    const other = await press('new-here', 'passkey', { page: d.page })
    await d.page.evaluate((list) => localStorage.setItem('forest-test/passkeys', list!), list)
    const prefix = lineOf(gone, 'passkey id: ')!.split('…')[0]!
    const { credentials } = await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.authenticator })
    const removed = credentials.filter((c) => Buffer.from(c.credentialId, 'base64').toString('base64url').startsWith(prefix))
    assert.equal(removed.length, 1)
    await d.cdp.send('WebAuthn.removeCredential', { authenticatorId: d.authenticator, credentialId: removed[0]!.credentialId })

    await open('app.forest.foundation', d.page)
    const first = await press('in-use', 'passkey', { page: d.page })
    assert.ok(first.includes('asks for the 1 passkey this device knows'), first.join('\n'))
    assert.deepEqual(await stood(d.page), ['Your passkey did not answer. Tap I already use Forest again to pick any Forest passkey, backups included.', 'NoAnswer'])
    const next = await press('in-use', 'passkey', { page: d.page })
    assert.ok(next.includes(`${ANY}: the ones this device knows did not answer`), next.join('\n'))
    assert.equal(lineOf(next, 'passkey id: '), lineOf(other, 'passkey id: '))
    assert.deepEqual(await stood(d.page), [inUse(other), ''])
    assert.equal(d.made, 2)
  } finally {
    await d.context.close()
  }
})

/** The root at `path`, opened afresh: the app's Start, drawn by its one script, with no passkey in use. */
async function openRoot(page: Page, path = '/') {
  await page.goto(at('app.forest.foundation', path))
  await page.waitForSelector('main.start-screen')
  return { start: await page.locator('main.start-screen').count(), scripts: await page.locator('script[type="module"]').count() }
}
const ROOT = { start: 1, scripts: 1 }

test('the root, and an old link at any depth, opens the app at Start when no passkey is in use', async () => {
  for (const path of ['/', '/message?to=someone', '/id', '/ai-apps/connect', '/test/more']) assert.deepEqual(await openRoot(device.page, path), ROOT, path)
})

const USE = 'I already use Forest'

/** The connect page at `host`, opened afresh with `query`: what it says of the request, and the buttons it shows. */
async function openConnect(page: Page, host: string, query = '') {
  await page.goto(at(host, `/test/connect${query}`))
  await page.waitForFunction(() => document.getElementById('asks')!.textContent !== '')
  return { asks: (await page.textContent('#asks'))!.split('\n'), shown: await page.locator('button:visible').allTextContents() }
}

test('the connect page goes on only for a connector it lists, asking nothing of any other', async () => {
  const { page } = device
  assert.deepEqual(await openConnect(page, 'app.forest.foundation'), { asks: ['An AI app sends you here when you connect it to Forest. Unlock to see your connections.'], shown: [USE] })
  const elsewhere = 'https://elsewhere.example'
  const request = signRequest(await keysOf(crypto.getRandomValues(new Uint8Array(32)), elsewhere), { connector: elsewhere, name: 'Stand-in AI', client: `${elsewhere}/client.json`, redirect: `${elsewhere}/callback`, challenge: 'c'.repeat(43), until: Date.now() + 600_000 })
  const before = sent.length
  assert.deepEqual(await openConnect(page, 'app.forest.foundation', `?request=${encodeURIComponent(request)}`), {
    asks: [`This sign-in goes through ${elsewhere}, which this app does not hand keys to.`],
    shown: [USE],
  })
  assert.deepEqual(
    sent.slice(before).filter((r) => !new URL(r.split(' ')[1]!).port),
    [],
    'nothing asked of it, or of any connector',
  )
})

/** A TLS front on loopback for `targets`, each name passed on to the server on loopback given for it; every request it took, as its method, name, path and Origin. Its certificate is made here, for those names alone. */
async function tlsFront(targets: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'forest-tls-'))
  const key = join(dir, 'key.pem')
  const cert = join(dir, 'cert.pem')
  const names = Object.keys(targets).map((n) => `DNS:${n}`).join(',')
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=forest-test', '-addext', `subjectAltName=${names}`, '-keyout', key, '-out', cert], { stdio: 'ignore' })
  const tls = { key: readFileSync(key), cert: readFileSync(cert) }
  rmSync(dir, { recursive: true, force: true })
  const seen: Array<{ method: string; name: string; path: string; origin: string }> = []
  const server = createHttpsServer(tls, (req, res) => {
    const name = (req.headers.host ?? '').replace(/:\d+$/, '')
    seen.push({ method: req.method!, name, path: new URL(req.url!, 'https://x').pathname, origin: req.headers.origin ?? '' })
    const target = targets[name]
    if (!target) return void res.writeHead(404).end()
    const passed = httpRequest(`${target}${req.url}`, { method: req.method, headers: req.headers }, (answer) => {
      res.writeHead(answer.statusCode!, answer.headers)
      answer.pipe(res)
    })
    passed.on('error', () => res.writeHead(502).end())
    req.pipe(passed)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    port: (server.address() as AddressInfo).port,
    seen,
    stop: async () => {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}

/** A stand-in AI app on loopback: its client document, and /callback, where the browser comes back. */
async function standInAiApp() {
  let origin = ''
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname
    if (path === '/client.json') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ client_id: `${origin}/client.json`, client_name: 'Stand-in AI', redirect_uris: [`${origin}/callback`], token_endpoint_auth_method: 'none' }))
    } else if (path === '/callback') res.writeHead(200, { 'content-type': 'text/html' }).end('<p>Back at the AI app.</p>')
    else res.writeHead(404).end()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const verifier = b64u.encode(randomBytes(32))
  return {
    origin,
    id: `${origin}/client.json`,
    redirect: `${origin}/callback`,
    verifier,
    /** Where the AI app sends the browser to sign in, with its PKCE challenge. */
    authorize: (connector: string) => {
      const u = new URL(`${connector}/authorize`)
      const params = { response_type: 'code', client_id: `${origin}/client.json`, redirect_uri: `${origin}/callback`, code_challenge: b64u.encode(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', state: 'state-1', resource: `${connector}/` }
      for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
      return u.href
    },
    stop: async () => {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}

test('connecting in the browser, end to end: a made-up link shows and writes nothing, No goes back, then unlock, tick, Connect, back at the AI app, its preflights really sent; End, and the AI app’s next call answers 401; the app’s own screen asks the passkey as it opens, offers the market profiles alone, never People, in one compact column, and once connected shows the prompt to copy, then opens the AI app with a code in a new tab and goes home; Your AI then lists it, read from the Profiles folder on a device that remembered none; and with no profile yet, Make your first profile comes back to the same sign-in with it ticked', async () => {
  const CONNECTOR = CONNECTORS[0]!
  const app = at('localhost', '')
  const hosts = await startHosts(1, [], [HOST])
  const dataDir = mkdtempSync(join(tmpdir(), 'forest-connector-'))
  let connector: Connector | undefined
  const listening = await serveConnector(0, '127.0.0.1', () => connector!.origin, (req) => connector!.handle(req))
  connector = await createConnector({ dataDir, publicUrl: CONNECTOR, appUrl: `${app}/test/connect`, loopback: true })
  const ai = await standInAiApp()
  const front = await tlsFront({ [new URL(CONNECTOR).hostname]: listening.address, [new URL(HOST).hostname]: hosts.urls[0]! })
  const other = await launch([`MAP ${new URL(CONNECTOR).hostname}:443 127.0.0.1:${front.port}`, `MAP ${new URL(HOST).hostname}:443 127.0.0.1:${front.port}`])
  // Node reaches the test host at its loopback address, the host's own origin in its entries: nothing leaves this machine.
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const address = input instanceof Request ? input.url : String(input)
    return realFetch(address.startsWith(`${HOST}/`) ? `${hosts.urls[0]}${address.slice(HOST.length)}` : input, init)
  }
  try {
    const d = await newDevice(other, false, { ignoreHTTPSErrors: true })
    const { page } = d
    await open('localhost', page)
    await press('new-here', 'passkey', { page })

    // The person's Profiles folder and one profile, started from Node with the seed the passkey gives, as the first run would.
    await page.goto(at('localhost', '/harness/harness.html'))
    await page.waitForFunction(() => document.title === 'ready')
    const seed = b64u.decode(await page.evaluate(() => (globalThis as unknown as { person: Person }).person.seed()))
    for (const label of ['', 'tutoring/tutor']) {
      const main = await mainKey(seed, label)
      await hosts.gift(folderIdOf(main.publicKey), 100, [HOST])
      await startFolder(main, label, { hosts: [HOST] })
    }
    await writeStarted(seed, [{ label: 'tutoring/tutor', hosts: [HOST] }], [HOST])
    const atConnector = () => front.seen.filter((r) => r.name === new URL(CONNECTOR).hostname).map((r) => `${r.method} ${r.path} ${r.origin}`)
    const backAtAiApp = () => page.waitForURL((u) => u.origin === ai.origin && u.pathname === '/callback')

    // A made-up link naming the connector: it answers that the request is not its own; nothing shown to connect, nothing else asked.
    const madeUp = signRequest(await keysOf(crypto.getRandomValues(new Uint8Array(32)), CONNECTOR), { connector: CONNECTOR, name: 'Made up', client: ai.id, redirect: 'https://elsewhere.example/callback', challenge: 'c'.repeat(43), until: Date.now() + 600_000 })
    const before = front.seen.length
    assert.deepEqual(await openConnect(page, 'localhost', `?request=${encodeURIComponent(madeUp)}`), {
      asks: ['The connector does not answer for this sign-in (not_ours). Start it again from the AI app.'],
      shown: [USE],
    })
    assert.deepEqual(
      front.seen.slice(before).map((r) => `${r.method} ${r.name}${r.path}`),
      [`GET ${new URL(CONNECTOR).hostname}/request`],
    )

    // The AI app sends the browser to sign in; the page shows what the connector answered. No goes back through the connector.
    await page.goto(ai.authorize(CONNECTOR))
    await page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
    const asked = await openConnect(page, 'localhost', new URL(page.url()).search)
    assert.deepEqual(asked.asks.slice(0, 3), ['AI app: Stand-in AI', `goes back to: ${ai.origin}`, `connector: ${CONNECTOR}`])
    assert.match(asked.asks[3]!, /^good until: .*\d{4}.*\d{1,2}:\d{2}/, 'the date with the time')
    assert.deepEqual(asked.shown, [USE, 'Connect', 'No'])
    assert.ok(await page.isDisabled('#connect'), 'nothing to connect before a passkey unlocks')
    await Promise.all([backAtAiApp(), page.click('#no')])
    assert.equal(new URL(page.url()).searchParams.get('error'), 'access_denied')

    // Again, and this time: unlock, tick, Connect, and back at the AI app with a code, which it redeems.
    await page.goto(ai.authorize(CONNECTOR))
    await page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
    await page.waitForFunction(() => document.getElementById('asks')!.textContent!.startsWith('AI app'))
    const unlocked = await press('in-use', 'passkey', { page })
    assert.ok(unlocked.includes('1 started profile') && unlocked.includes('no connection'), unlocked.join('\n'))
    await page.check('#profile-0')
    await Promise.all([backAtAiApp(), page.click('#connect')])
    const back = new URL(page.url())
    assert.equal(back.searchParams.get('iss'), CONNECTOR)
    const form = { grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: ai.redirect, client_id: ai.id, code_verifier: ai.verifier, resource: `${CONNECTOR}/` }
    const tokenAnswer = await realFetch(`${listening.address}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) })
    assert.equal(tokenAnswer.status, 200)
    const { access_token: token } = (await tokenAnswer.json()) as { access_token: string }
    const call = () =>
      realFetch(`${listening.address}/`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      })
    assert.equal((await call()).status, 200)

    // End, on the connect page, opened with no request.
    await openConnect(page, 'localhost')
    await press('in-use', 'passkey', { page })
    assert.match((await page.textContent('#connections'))!, /^Stand-in AI through https:\/\/mcp\.forest\.foundation: tutoring\/tutor, since /)
    const ended = await press('end-0', 'ending', { page })
    for (const line of ['connector: ended', 'tutoring/tutor: ended', 'ended', 'no connection']) assert.ok(ended.includes(line), ended.join('\n'))
    assert.equal((await call()).status, 401)

    // The preflights reached the connector, from the page's origin, each before its POST; the one POST /connect is Connect's.
    const seen = atConnector()
    for (const path of ['/connect', '/end']) {
      const preflight = seen.indexOf(`OPTIONS ${path} ${app}`)
      assert.ok(preflight >= 0 && preflight < seen.indexOf(`POST ${path} ${app}`), seen.join('\n'))
    }
    assert.equal(seen.filter((r) => r.startsWith('POST /connect')).length, 1)

    // The app's own screen for a sign-in, People now listed among the started folders: it offers the market profiles alone.
    await writeStarted(seed, [{ label: 'people', hosts: [HOST] }], [HOST])
    await page.goto(ai.authorize(CONNECTOR))
    await page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
    await page.goto(`${app}/${new URL(page.url()).search}`)
    await page.getByRole('heading', { name: 'Connect Stand-in AI' }).waitFor()
    // The passkey asked as the screen opens, with no press: the profiles show by themselves.
    await page.locator('.pick-list').waitFor()
    assert.deepEqual(await page.locator('.pick-list li').allTextContents(), ['Tutoringtutor'], 'People is not offered')
    // One compact column: Connect and Not now right under the profiles, never at the window's foot.
    const listEnd = (await page.locator('.pick-list').boundingBox())!
    const notNow = (await page.getByRole('button', { name: 'Not now' }).boundingBox())!
    assert.ok(notNow.y - (listEnd.y + listEnd.height) < 160, `Not now right under the profiles: ${notNow.y - (listEnd.y + listEnd.height)}px`)
    await Promise.all([backAtAiApp(), page.getByRole('button', { name: 'Not now' }).click()])
    assert.equal(new URL(page.url()).searchParams.get('error'), 'access_denied')

    // Connected on the app's own screen: done, the one prompt to copy into the AI app, copied, then Back to it with its code.
    await d.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: app })
    await page.goto(ai.authorize(CONNECTOR))
    await page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
    await page.goto(`${app}/${new URL(page.url()).search}`)
    await page.locator('.pick-list input').first().check()
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page.getByRole('heading', { name: 'Stand-in AI is connected' }).waitFor()
    // A check, one line naming the AI app, the prompt as a quote and no card, Copy beside it, Back right under it.
    assert.equal(await page.locator('main.connected .done-mark').count(), 1, 'a check')
    await page.getByText('Paste this in a new Stand-in AI chat:', { exact: true }).waitFor()
    assert.equal(await page.locator('main.connected .card').count(), 0, 'no card around the prompt')
    const quote = (await page.locator('main.connected blockquote').boundingBox())!
    const copyAt = (await page.getByRole('button', { name: 'Copy', exact: true }).boundingBox())!
    assert.ok(copyAt.x >= quote.x + quote.width - 1 && copyAt.y < quote.y + quote.height, `Copy beside the quote: ${JSON.stringify({ quote, copyAt })}`)
    const backAt = (await page.getByRole('button', { name: 'Back to Stand-in AI' }).boundingBox())!
    assert.ok(backAt.y - (quote.y + quote.height) < 120, `Back right under the prompt: ${backAt.y - (quote.y + quote.height)}px`)
    // Remembered at once, so Your AI lists it in every tab: its name and its one profile.
    const rememberedAi = () => page.evaluate(() => (JSON.parse(localStorage.getItem('forest/app')!) as { ai: { name: string; profiles: number }[] | null }).ai)
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('forest/app')!) as { ai: unknown[] | null }).ai?.length === 1)
    assert.deepEqual((await rememberedAi())!.map((a) => [a.name, a.profiles]), [['Stand-in AI', 1]])
    await page.getByText(FIRST_PROMPT, { exact: true }).waitFor()
    assert.equal(page.url().startsWith(app), true, 'still in the app till Back')
    await page.getByRole('button', { name: 'Copy', exact: true }).click()
    await page.getByRole('button', { name: 'Copied', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), FIRST_PROMPT)
    // Back opens the AI app's own address with its code in a new tab, and this tab goes home: never left on a blank page.
    const [aiTab] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Back to Stand-in AI' }).click()])
    await aiTab.waitForURL((u) => u.origin === ai.origin && u.pathname === '/callback')
    assert.equal(new URL(aiTab.url()).searchParams.get('iss'), CONNECTOR)
    assert.ok(new URL(aiTab.url()).searchParams.get('code'), 'a code to redeem')
    await aiTab.close()
    // Home, or the setup step the person is at: the sign-in's request gone from the address.
    await page.waitForURL((u) => u.origin === app && !u.searchParams.has('request'))
    assert.equal(await page.getByRole('heading', { name: 'Stand-in AI is connected' }).count(), 0, 'this tab is home, the done state gone')

    // Your AI on a device that read none before this AI app connected, the seed not held: the passkey
    // asked as it opens, and the AI app listed from the Profiles folder, with End.
    await page.goto(`${app}/`)
    await page.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('forest/app')!) as Record<string, unknown>
      localStorage.setItem('forest/app', JSON.stringify({ ...kept, setup: 'done', ai: [] }))
    })
    const askedBefore = d.asked
    await page.goto(`${app}/you/ai`)
    const row = page.locator('main.your-ai .rows:not(.ways) .row').first()
    await row.waitFor()
    assert.equal((await row.innerText()).replace(/\s+/g, ' ').trim(), 'Stand-in AI 1 profile End')
    assert.equal(d.asked, askedBefore + 1, 'the passkey asked once, as Your AI opened')
    // One connected: no big buttons, one row more, Connect another AI, which opens the ways as rows.
    assert.equal(await page.locator('main.your-ai .two-up').count(), 0, 'not setup’s big buttons')
    assert.equal(await page.getByRole('link', { name: 'Add to Claude' }).count(), 0, 'the ways closed')
    const another = page.getByRole('button', { name: 'Connect another AI' })
    assert.equal(await another.getAttribute('aria-expanded'), 'false')
    await another.click()
    assert.deepEqual(await page.locator('main.your-ai .ways .row').allInnerTexts(), ['Add to Claude', 'Add to ChatGPT', 'Another AI'], 'Stand-in AI is neither Claude nor ChatGPT')
    await another.click()
    assert.equal(await page.locator('main.your-ai .ways').count(), 0, 'closed again')

    // A browser that remembers a passkey that is gone, as an AI app's sign-in window does after an earlier try: the
    // screen asks for any Forest passkey, never that one alone, so the person's own answers and the profiles show.
    await page.evaluate(() => {
      const gone = { id: 'Z29uZQ', kind: 'main' }
      const kept = JSON.parse(localStorage.getItem('forest/app')!) as Record<string, unknown>
      localStorage.setItem('forest/app', JSON.stringify({ ...kept, passkey: gone }))
      localStorage.setItem('forest-test/passkeys', JSON.stringify([gone]))
    })
    await page.goto(ai.authorize(CONNECTOR))
    await page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
    await page.goto(`${app}/${new URL(page.url()).search}`)
    await page.getByRole('heading', { name: 'Connect Stand-in AI' }).waitFor()
    await page.locator('.pick-list').waitFor()
    assert.deepEqual(await page.locator('.pick-list li').allTextContents(), ['Tutoringtutor'], 'in with the passkey this device keeps')
    assert.notEqual(await page.evaluate(() => (JSON.parse(localStorage.getItem('forest/app')!) as { passkey: { id: string } }).passkey.id), 'Z29uZQ', 'the one that answered is in use')

    // Someone with no market profile yet: "No profiles yet." and Make your first profile, which starts one and comes
    // back to the same sign-in with it ticked; Connect, and done.
    const n = await newDevice(other, false, { ignoreHTTPSErrors: true })
    try {
      await open('localhost', n.page)
      await press('new-here', 'passkey', { page: n.page })
      await n.page.goto(at('localhost', '/harness/harness.html'))
      await n.page.waitForFunction(() => document.title === 'ready')
      const freshSeed = b64u.decode(await n.page.evaluate(() => (globalThis as unknown as { person: Person }).person.seed()))
      const profilesKey = await mainKey(freshSeed, '')
      await hosts.gift(folderIdOf(profilesKey.publicKey), 100, [HOST])
      await startFolder(profilesKey, '', { hosts: [HOST] })
      await n.page.goto(ai.authorize(CONNECTOR))
      await n.page.waitForURL((u) => u.origin === app && u.pathname === '/test/connect')
      await n.page.goto(`${app}/${new URL(n.page.url()).search}`)
      await n.page.getByText('No profiles yet.', { exact: true }).waitFor()
      assert.equal(await n.page.locator('.pick-list').count(), 0)
      await n.page.getByRole('button', { name: 'Make your first profile' }).click()
      await n.page.getByRole('heading', { name: 'New profile' }).waitFor()
      await n.page.getByRole('button', { name: 'Tutoring', exact: true }).click()
      await n.page.getByRole('dialog').getByRole('button', { name: 'Start' }).first().click()
      await n.page.getByRole('heading', { name: 'Connect Stand-in AI' }).waitFor({ timeout: 90_000 })
      await n.page.locator('.pick-list').waitFor()
      assert.equal(await n.page.locator('.pick-list input:checked').count(), 1, 'the new profile ticked')
      await n.page.getByRole('button', { name: 'Connect', exact: true }).click()
      await n.page.getByRole('heading', { name: 'Stand-in AI is connected' }).waitFor()
    } finally {
      await n.context.close()
    }
  } finally {
    globalThis.fetch = realFetch
    await other.close()
    await front.stop()
    await ai.stop()
    listening.server.closeAllConnections()
    await new Promise((done) => listening.server.close(done))
    await connector.close()
    rmSync(dataDir, { recursive: true, force: true })
    await hosts.stop()
  }
})

test("a passkey made before the rebuild, on a device that kept the list #62 kept: the list is left out; picked, it is dropped, the line says so and what to tap, and I'm new here then makes one", async () => {
  const d = await newDevice()
  try {
    const id = crypto.getRandomValues(new Uint8Array(16))
    const privateKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'der', type: 'pkcs8' })
    await d.cdp.send('WebAuthn.addCredential', {
      authenticatorId: d.authenticator,
      credential: { credentialId: Buffer.from(id).toString('base64'), isResidentCredential: true, rpId: 'app.forest.foundation', privateKey: privateKey.toString('base64'), userHandle: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64'), signCount: 0 },
    })
    await open('app.forest.foundation', d.page)
    await d.page.evaluate((id) => localStorage.setItem('forest-test/passkeys', JSON.stringify([id])), Buffer.from(id).toString('base64url'))
    const about = await open('app.forest.foundation', d.page)
    assert.ok(about.includes('passkeys this device knows: 0'), about.join('\n'))
    const old = await press('in-use', 'passkey', { page: d.page })
    assert.ok(old.includes(ANY), old.join('\n'))
    assert.deepEqual(await stood(d.page), [
      "This passkey is from the old app and no longer works. This browser told your password manager to remove it. If you already made a new Forest passkey, tap I already use Forest and pick the other one. If not, tap I'm new here.",
      'MadeBeforeRebuild',
    ])
    assert.equal(d.made, 0, 'nothing made')
    assert.deepEqual(await passkeys(d), [], 'dropped')

    const made = await press('new-here', 'passkey', { page: d.page })
    assert.equal(d.made, 1, 'one tap made one')
    assert.deepEqual(await stood(d.page), [inUse(made), ''])
    assert.match(lineOf(await press('word', 'first-word', { page: d.page }), 'first word: ')!, /^[a-z]+$/)
  } finally {
    await d.context.close()
  }
})

test('the seed is held 15 minutes, then the passkey is asked again', async () => {
  const { page } = device
  await page.clock.install()
  await open('app.forest.foundation')
  await press('in-use', 'passkey')
  const asked = device.asked
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  await page.clock.runFor(HOLD_MS - 60_000)
  await press('word', 'first-word')
  assert.equal(device.asked, asked, 'held: nothing asked')
  await page.clock.runFor(HOLD_MS + 1000)
  assert.equal(lineOf(await press('word', 'first-word'), 'first word: '), first.word)
  assert.equal(device.asked, asked + 1, 'dropped: the passkey asked again')
})

test('with no passkey in use, a step pressed, of the first run or the other checks, shows the line that points at the two buttons, and no error; the ID check’s, with nothing of it kept, say so and ask for nothing', async () => {
  const d = await newDevice()
  try {
    await open('app.forest.foundation', d.page)
    for (const [button, out] of [
      ['run-finish', 'run-finish-out'],
      ['run-show', 'run-show-out'],
      ['word', 'first-word'],
    ] as const) {
      assert.deepEqual(await press(button, out, { page: d.page }), [NONE_STEP], button)
    }
    assert.deepEqual(await press('id-finish', 'id-finish-out', { page: d.page }), [`No check is open on this device. Next: ${ID_NONE}`])
    assert.deepEqual(await press('id-keep', 'id-keep-out', { page: d.page }), [`No finished ID check is kept on this device. Next: ${ID_NONE}`])
    assert.deepEqual(await stood(d.page), [NONE, ''])
    assert.deepEqual([d.asked, d.made], [0, 0], 'nothing asked, nothing made')
  } finally {
    await d.context.close()
  }
})

test('the old app leaves: a root its worker holds is reloaded with no worker, no cache and no registration', async () => {
  const d = await newDevice()
  const { page } = d
  const state = () =>
    page.evaluate(async () => ({
      held: navigator.serviceWorker.controller !== null,
      registrations: (await navigator.serviceWorker.getRegistrations()).length,
      caches: (await caches.keys()).sort(),
    }))
  const gone = { held: false, registrations: 0, caches: [] }
  try {
    assert.deepEqual(await openRoot(page), ROOT)
    assert.deepEqual(await state(), gone, 'the page registers no worker')
    oldApp = true
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js')
      if (!navigator.serviceWorker.controller) await new Promise((held) => navigator.serviceWorker.addEventListener('controllerchange', held, { once: true }))
    })
    assert.deepEqual(await state(), { held: true, registrations: 1, caches: ['shell', 'workbox-precache-v2'] }, 'the old worker holds the page')
    oldApp = false
    await page.evaluate(() => void ((globalThis as { before?: true }).before = true))
    const reloaded = page.waitForEvent('load')
    await page.evaluate(() => void navigator.serviceWorker.getRegistration().then((r) => r?.update()))
    await reloaded
    await page.waitForFunction(() => document.querySelector('main.start-screen') !== null)
    assert.equal(await page.evaluate(() => (globalThis as { before?: true }).before), undefined, 'the page was loaded again')
    assert.deepEqual(await state(), gone)
  } finally {
    oldApp = false
    await d.context.close()
  }
})

test('the host’s client runs in Chromium: a gift’s reference made and its ticket redeemed at the test host, and a piece request built', async () => {
  const hosts = await startHosts(1)
  const context = await browser.newContext(SCREEN)
  try {
    const page = await context.newPage()
    await page.goto(at('localhost', '/harness/harness.html'))
    await page.waitForFunction(() => document.title === 'ready')
    const inPage = <K extends keyof Credits>(name: K, ...args: Parameters<Credits[K]>) =>
      page.evaluate(([name, args]) => (globalThis as unknown as { credits: Record<string, (...a: unknown[]) => unknown> }).credits[name]!(...args), [name, args] as const) as ReturnType<Credits[K]>
    const origin = hosts.origins[0]!
    const folder = base58.encode(crypto.getRandomValues(new Uint8Array(32)))

    const salt = await inPage('newSalt')
    const reference = await inPage('giftReference', folder, salt)
    assert.equal(reference, await client.giftReference(folder, salt), 'the reference Node makes')
    assert.equal(await inPage('redeemGift', origin, folder, salt, hosts.ticket(origin, reference, 10)), 10 * client.MILLION, 'redeemed from Chromium')

    const piece = await inPage('pieceRequest', origin)
    assert.equal(piece.count, 1)
    assert.equal(piece.reference, await client.referenceOf(b64u.decode(piece.request)), 'its reference, as Node reads the request')
  } finally {
    await context.close()
    await hosts.stop()
  }
})

test('the proofs page makes each proof on one thread, two and up to four, in its worker, and checks each, each setup file fetched once a run; and takes in two lists of 10,000 lines', async () => {
  // At localhost: Chromium gives no crypto.subtle to the worker of an origin only taken as secure by
  // its flag, as app.forest.foundation is here; on the real https address it does. In a context of
  // its own: the hold's test put Playwright's clock on the other page, and the page counts seconds.
  const { page, context } = await newDevice()
  // WebKit names no clipboard permission: there Copy is left to its own rules.
  if (ENGINE === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: at('localhost', '') })
  await page.goto(at('localhost', '/test/proofs'))
  assert.equal(await page.textContent('h1'), 'Forest is being rebuilt. This is a test page.')
  const cores = await page.evaluate(() => navigator.hardwareConcurrency)
  assert.ok(cores >= 2, `two threads need two cores, and this machine has ${cores}`)
  /** The threads snarkjs started, as the workers it started from blob: URLs. */
  let started = 0
  page.on('worker', (worker) => void (worker.url().startsWith('blob:') && started++))
  const shown = () => document.getElementById('out')!.textContent!
  const idle = () => page.waitForFunction(() => !(document.getElementById('one') as HTMLButtonElement).disabled, undefined, { timeout: 600_000, polling: 1000 })
  const threads = { one: 1, two: 2, four: Math.min(4, cores) }
  for (const [button, count] of Object.entries(threads)) {
    const requested = sent.length
    started = 0
    await page.click(`#${button}`)
    // While a proof is made, the page's own thread answers at once, and the row counts the seconds.
    await page.waitForFunction(() => /^ {2}made in .*\d+ s…$/m.test(document.getElementById('out')!.textContent!), undefined, { timeout: 120_000 })
    const asked = performance.now()
    await page.evaluate(shown)
    assert.ok(performance.now() - asked < 1000, `the page answered while a proof was made, ${button}`)
    await idle()
    // Playwright tells of the workers a worker starts in Chromium alone.
    if (ENGINE === 'chromium') assert.equal(started, count === 1 ? 0 : count, `the threads snarkjs started, ${button}`)
    const setups = sent.slice(requested).filter((r) => new URL(r.slice(4)).pathname.startsWith('/setups/'))
    assert.equal(setups.length, 8, setups.join('\n'))
    assert.equal(new Set(setups).size, 8, `each file once, ${button}`)
  }
  await page.click('#lists')
  await page.waitForFunction(() => /^ {2}the app takes it in .*\d+ s…$/m.test(document.getElementById('out')!.textContent!), undefined, { timeout: 120_000 })
  await idle()

  const text = (await page.textContent('#out'))!
  const lines = text.split('\n')
  assert.ok(!/…|ERROR|REFUSED|\bNOT?\b|memory/.test(text), text)
  assert.match(lineOf(lines, 'browser: ')!, ENGINE === 'webkit' ? /Version\/[\d.]+ Safari\// : /HeadlessChrome/)
  assert.equal(lineOf(lines, 'cores: '), String(cores))
  // The tables: a row's name, then one cell a run, apart by three spaces or more.
  const [proofs, lists] = text.split('\n\n').slice(1).map((block) => block.split('\n').map((l) => l.split(/ {3,}/)))
  const TIME = /^[\d.]+ m?s$/
  const check = (table: string[][], runs: number) => {
    const row = (name: string | RegExp, from = 0) => table.findIndex((r, i) => i >= from && (typeof name === 'string' ? r[0] === name : name.test(r[0]!)))
    const each = (at: number, shows: RegExp | string) => {
      assert.ok(at >= 0, text)
      assert.equal(table[at]!.length, 1 + runs, table[at]!.join(' | '))
      for (const cell of table[at]!.slice(1)) typeof shows === 'string' ? assert.equal(cell, shows, table[at]![0]) : assert.match(cell, shows, table[at]![0])
    }
    const alone = (name: string) => assert.deepEqual(table[row(name)], [name], `${name} names its row alone`)
    return { row, each, alone }
  }
  {
    const { row, each, alone } = check(proofs!, 3)
    assert.deepEqual(proofs![0], ['', 'run 1', 'run 2', 'run 3'])
    assert.deepEqual(proofs![1], ['', 'one thread', 'two threads', 'up to four'])
    assert.deepEqual(proofs![3], ['threads', '1, the worker’s own', '2, snarkjs’s', `${threads.four}, snarkjs’s`])
    for (const step of ['start the worker, load the code', 'a throwaway verifier signs', 'a throwaway index writes two lists', 'the app takes them in']) each(row(step), TIME)
    for (const proof of ['verification proof, in a folder', 'verification proof, for one reader', 'facts proof, one fact shown', 'reports proof, 24 labels, 6 proofs', 'trust proof']) {
      alone(proof)
      const at = row(proof)
      if (proof === 'verification proof, for one reader') each(row('  setup files', at), 'above')
      else each(row(/^ {2}setup files, [\d.]+ MB$/, at), /^[\d.]+ m?s, network$/)
      each(row('  made in', at), TIME)
      each(row('  checked in', at), /^[\d.]+ m?s, checked$/)
    }
    each(row('all five, made'), TIME)
    each(row("all five, from the worker's start"), TIME)
    each(row('every one checked'), 'yes')
  }
  {
    const { row, each, alone } = check(lists!, 1)
    assert.deepEqual(lists![0], ['', 'run 4'])
    assert.deepEqual(lists![1], ['', '10,000 lines'])
    each(row('start the worker, load the code'), TIME)
    for (const [list, mb] of [['reports', '0.36'], ['trust', '0.44']]) {
      alone(`${list} list, 10,000 lines`)
      const at = row(`${list} list, 10,000 lines`)
      each(row('  the index writes it', at), new RegExp(`^[\\d.]+ m?s, ${mb} MB$`))
      each(row('  the app takes it in', at), /^[\d.]+ m?s, checked$/)
    }
    each(row("both, from the worker's start"), TIME)
    each(row('every one checked'), 'yes')
  }

  await page.click('#copy')
  await page.waitForFunction(() => document.getElementById('copy')!.textContent !== 'Copy the times')
  assert.equal(await page.textContent('#copy'), 'Copied')
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text)
  for (const line of lines) console.log(`  ${line}`)
  await context.close()
})

/** The first run's steps on `page`: a button pressed and its lines, as `press` gives them; the line naming the next step. */
const runStep = (page: Page, id: string, failing = false) => press(id, `${id}-out`, { page, failing })
const nextStep = async (page: Page) => (await page.textContent('#run-next'))!.replace(/^Next: /, '')
/** What the first run keeps on the device, or under `at` the ID check, by name, as it is kept. */
const keptOn = (page: Page, at = 'forest-test/run/') =>
  page.evaluate((at) => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith(at)).map((k) => [k.slice(at.length), JSON.parse(localStorage.getItem(k)!)])), at)

/** The test verifier and host, standing in for the real ones, the verifier taking the page's own origin at app.forest.foundation alone, unless told others; the host pinging a push service where given `pushes`. */
async function services(origins: readonly string[] = [at('app.forest.foundation', '')], pushes?: Pushes) {
  const secret = await verifierSecret()
  const stripe = await startStripe()
  const hosts = await startHosts(1, [secret.sponsor], [HOST], { stripe, app: at('app.forest.foundation', '') }, pushes)
  const verifier = await startVerifier(secret, HOST, { VERIFIER_NAME: new URL(VERIFIER).host, APP_ORIGINS: origins.join(',') })
  // The index, which no pass here runs: it signs no list, so the screens ask it and make no proof.
  const index = await startIndex(hosts.urls, [])
  standIns.set(HOST, hosts.urls[0]!)
  standIns.set(VERIFIER, verifier.address)
  standIns.set(INDEX, index.url)
  stripePages = stripe
  const offer = (await (await fetch(`${verifier.address}/`)).json()) as { face: { key: string; consent: string; deletion: string }; agree: string; consent: string; id: { cancelRight: string } }
  return {
    verifier,
    hosts,
    stripe,
    offer,
    async stop() {
      standIns.clear()
      stripePages = undefined
      await verifier.stop()
      await index.stop()
      await hosts.stop()
      await stripe.close()
    },
  }
}

/** A device with a passkey made on the test page at `host`, with I'm new here. */
async function withPasskey(host: string) {
  const d = await newDevice()
  await open(host, d.page)
  await press('new-here', 'passkey', { page: d.page })
  return d
}

/** Step 1 read, and its line ticked. */
async function readAndTick(page: Page) {
  await runStep(page, 'run-read')
  await page.check('#run-agree')
}

/** A check opened from the page by `button`, which goes to its page: its session's id. */
async function openCheck(page: Page, button = '#run-open') {
  await Promise.all([page.waitForURL(`${CHECK_PAGE}/**`), page.click(button)])
  return new URL(page.url()).pathname.split('/').at(-1)!
}

/**
 * A buyer, in Node: a goods-selling buyer's folder started at the test host with a gift, which starts
 * a conversation with the seller's `folder` there and gives it a handshake. Node reaches the host at
 * its loopback address for this alone. Gives the buyer's folder id.
 */
async function buyerDeal(hosts: Awaited<ReturnType<typeof services>>['hosts'], folder: string): Promise<string> {
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const address = input instanceof Request ? input.url : String(input)
    return realFetch(address.startsWith(`${HOST}/`) ? `${hosts.urls[0]}${address.slice(HOST.length)}` : input, init)
  }
  try {
    const BUYER = 'goods-selling/buyer'
    const main = await mainKey(newSeed(), BUYER)
    await hosts.gift(folderIdOf(main.publicKey), 10, [HOST])
    const me = { ...(await startFolder(main, BUYER, { hosts: [HOST] })).app, hosts: [HOST] }
    await startConversation(me, { folder, hosts: [HOST] }, { text: 'Is the coat still for sale?' }, { [HOST]: await hosts.pieces(HOST, 3) })
    const [conversation] = (await readConversations(me)).conversations
    await giveHandshake(me, main, conversation!, { text: 'Deal.' }, { [HOST]: await hosts.pieces(HOST, 3) })
    return me.folder
  } finally {
    globalThis.fetch = realFetch
  }
}

const STEPS_LEFT = '4, redeem the gift (if one is left), 5, start the Profiles folder (if it is not started), then 6, keep the signature'
const NOTHING_KEPT = '1, read the verifier: nothing is kept from a run'

test('the first run: the check, its gift, the Profiles folder started with it, the signature kept, each step timed, what must survive kept on the device, locked once finished, and removed when the run ends', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    assert.equal(await nextStep(page), NOTHING_KEPT)
    const unread = await runStep(page, 'run-open', true)
    assert.ok(unread.includes('ERROR Error: Read the verifier first (1), then tick the line under its texts: no check is opened before.'), unread.join('\n'))

    const read = await runStep(page, 'run-read')
    assert.match(lineOf(read, 'read the verifier took ')!, /ms$/)
    assert.equal(lineOf(read, 'name: '), 'verifier.forest.foundation')
    assert.equal(lineOf(read, 'gift: '), `10 credits for a first face check, at ${HOST}`)
    assert.equal(await page.textContent('#run-consent'), s.offer.face.consent)
    assert.equal(await page.textContent('#run-deletion'), s.offer.face.deletion)
    assert.equal(await page.textContent('#run-agree-text'), 'I am 18 or older and I agree')
    const unticked = await runStep(page, 'run-open', true)
    assert.ok(unticked.includes('ERROR Error: Read the verifier first (1), then tick the line under its texts: no check is opened before.'), unticked.join('\n'))
    await page.check('#run-agree')
    const sessionId = await openCheck(page)
    s.verifier.face(sessionId, 'ada', 'In Progress')

    // Back from the check's page, with what Didit adds to the address: a fresh page, the seed not held.
    await open('app.forest.foundation', page, `/test?verificationSessionId=${sessionId}&status=In%20Progress`)
    assert.equal(await nextStep(page), '3, finish the check')
    assert.equal(await page.textContent('#run-passkey'), '', 'the run uses the passkey in use')
    assert.deepEqual(Object.keys(await keptOn(page)).sort(), ['check', 'passkey'])
    assert.equal((await keptOn(page)).check.sessionId, sessionId)
    const opened = sent.filter((r) => r === `POST ${VERIFIER}/face/session`).length
    const twice = await runStep(page, 'run-open', true)
    assert.ok(twice.includes('ERROR Error: This device keeps a check under way: next is 3, finish the check. To start again, forget this run first.'), twice.join('\n'))
    assert.equal(sent.filter((r) => r === `POST ${VERIFIER}/face/session`).length, opened, 'no check opened')

    // The window closed as step 3 asks for the run's passkey again, as a browser says it: NotAllowedError. The plain line, there and under the buttons, and no ERROR.
    await page.evaluate(() => {
      const get = navigator.credentials.get.bind(navigator.credentials)
      navigator.credentials.get = async () => {
        navigator.credentials.get = get
        throw new DOMException('closed', 'NotAllowedError')
      }
    })
    const closed = await runStep(page, 'run-finish')
    const still = `Your main passkey (${(await keptOn(page)).passkey.id.slice(0, 8)}…) is still in use.`
    assert.deepEqual(closed, [`Nothing happened: your passkey did not answer. Tap that button again to try again. ${still}`, 'NoAnswer'])
    assert.deepEqual(await stood(page), closed)
    const asked = d.asked
    const early = await runStep(page, 'run-finish', true)
    assert.equal(d.asked, asked + 1, 'the passkey asked on the tap')
    assert.match(lineOf(early, 'finish the check stopped after ')!, /ms$/, 'where it stopped, and when')
    assert.ok(early.includes('ERROR VerifierSaid not_approved: The verifier answered not_approved.'), early.join('\n'))
    assert.equal(await nextStep(page), '3, finish the check', 'the check still kept')

    s.verifier.face(sessionId, 'ada')
    const finished = await runStep(page, 'run-finish')
    assert.match(lineOf(finished, 'finish the check took ')!, /ms$/)
    assert.equal(lineOf(finished, 'signature: '), "by the face key, for this person's number, with 2 facts")
    assert.equal(lineOf(finished, 'gift: '), `a ticket for ${HOST}`)
    assert.ok(finished.includes('kept on this device, locked: the signature with its facts list, and the gift; the check stays till the run ends'), finished.join('\n'))
    assert.deepEqual(Object.keys(await keptOn(page)).sort(), ['check', 'finished', 'passkey'], 'the check kept beside what it gave back')

    // Nothing in the browser's storage holds what the check gave back in the clear.
    const answer = JSON.parse(answered.findLast((a) => a.path === '/face/signature')!.body) as { signature: VerifierSignature; gift: { ticket: string } }
    const stored = await page.evaluate(() => [localStorage, sessionStorage].flatMap((at) => Object.keys(at).map((k) => `${k}=${at.getItem(k)}`)).join('\n'))
    const secrets: [string, string][] = [
      ["the person's number", answer.signature.number],
      ['the signature', answer.signature.signature],
      ['the ticket', answer.gift.ticket],
      ...answer.signature.factList!.map((f): [string, string] => [`the fact ${f.name}`, JSON.stringify(f.value)]),
      ...answer.signature.factList!.map((f): [string, string] => [`the facts list, by the name ${f.name}`, `"${f.name}"`]),
    ]
    for (const [what, value] of secrets) assert.ok(!stored.includes(value), `${what} is kept in the clear`)
    assert.ok(stored.includes((await keptOn(page)).finished), 'what it gave back is kept, locked')

    const locked = (await keptOn(page)).finished
    const thrice = await runStep(page, 'run-open', true)
    assert.ok(thrice.includes(`ERROR Error: This device keeps a finished check: next is ${STEPS_LEFT}. To start again, forget this run first.`), thrice.join('\n'))
    assert.equal((await keptOn(page)).finished, locked, 'nothing replaced')

    await open('app.forest.foundation', page)
    assert.equal(await nextStep(page), STEPS_LEFT)
    const redeemed = await runStep(page, 'run-redeem')
    assert.match(lineOf(redeemed, 'open what this device keeps took ')!, /ms$/)
    assert.match(lineOf(redeemed, 'redeem the gift took ')!, /ms$/)
    assert.equal(lineOf(redeemed, 'added: '), '10 credits')
    assert.deepEqual(Object.keys(await keptOn(page)).sort(), ['check', 'finished', 'passkey'])
    assert.ok((await runStep(page, 'run-redeem')).includes('no gift is left in what this device keeps: it was redeemed, or the check gave none'))

    // Finished again within the hour: the same signature and ticket, the gift staying redeemed.
    const again = await runStep(page, 'run-finish')
    assert.ok(again.includes('kept on this device, locked, again: the signature, and the gift unless it was redeemed'), again.join('\n'))
    assert.ok((await runStep(page, 'run-redeem')).includes('no gift is left in what this device keeps: it was redeemed, or the check gave none'))

    const started = await runStep(page, 'run-start')
    assert.match(lineOf(started, 'start the Profiles folder took ')!, /ms$/)
    assert.equal(lineOf(started, 'taken by: '), HOST)
    const startedAgain = await runStep(page, 'run-start', true)
    assert.ok(startedAgain.includes('ERROR AlreadyStarted: This folder was started already.'), startedAgain.join('\n'))

    const kept = await runStep(page, 'run-keep')
    assert.match(lineOf(kept, 'keep the signature took ')!, /ms$/)
    const path = lineOf(kept, 'kept in the Profiles folder at: ')!
    assert.match(path, /^signature\/[0-9a-f]{32}$/)
    assert.ok(kept.includes('the run ends: nothing of it is kept on this device now'), kept.join('\n'))
    assert.deepEqual(await keptOn(page), {}, 'nothing kept once the signature is')
    assert.equal(await nextStep(page), NOTHING_KEPT)

    const shown = await runStep(page, 'run-show')
    const balance = Number(lineOf(shown, `the Profiles folder's balance at ${HOST}: `)!.replace(/ credits$/, ''))
    assert.ok(balance > 9.5 && balance < 10, `the gift, less the folder's start and the signature: ${balance}`)
    assert.equal(lineOf(shown, 'the verifier holds: '), 'a face signature yes, ID signatures 0, strong ones 0')
    assert.equal(lineOf(shown, 'free face tries left: '), '0; a face deletion: none')

    // A second check: the verifier has one for this person, and the signature it holds goes on from there.
    await readAndTick(page)
    const second = await runStep(page, 'run-open')
    for (const line of [
      'the verifier opened no face check: VerifierSaid face_tries_used',
      'it has a face check for this person already: it holds their face signature',
      'kept on this device, locked: that signature, with no facts list and no gift',
    ]) {
      assert.ok(second.includes(line), second.join('\n'))
    }
    assert.equal(await nextStep(page), STEPS_LEFT)
    assert.equal(lineOf(await runStep(page, 'run-keep'), 'kept in the Profiles folder at: '), path, 'the same signature, kept once, its list kept with it')
    assert.deepEqual(await keptOn(page), {})

    // Credits, on the Profiles folder the run started: what the test host sells, as ours does.
    const sells = await runStep(page, 'credits-sells')
    assert.equal(lineOf(sells, 'a piece is worth: '), '0.05 credits')
    assert.equal(lineOf(sells, '1,000 bytes of an entry cost: '), '0.0036 credits')
    assert.equal(lineOf(sells, 'a pack of 500 credits: '), '5 usd')
    const millionthsIn = (lines: string[], start: string) => Math.round(Number(lineOf(lines, start)!.replace(/ credits$/, '')) * 1_000_000)
    const profiles = `the Profiles folder's balance at ${HOST}: `
    const before = millionthsIn(await runStep(page, 'credits-balance'), profiles)

    // The smallest pack, paid on Stripe's page, answered here, which sends the person back to a fresh page: the passkey picked again.
    const back = page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame() && frame.url().startsWith(at('app.forest.foundation', '/test')))
    await page.click('#credits-pack')
    await back
    // The frame has moved but the new page may not be parsed yet: waited for, never read before it is there.
    await page.waitForFunction(() => (document.getElementById('about')?.textContent ?? '') !== '')
    await press('in-use', 'passkey', { page })
    assert.equal([...s.stripe.sessions.values()].filter((p) => p.metadata.credits === '500').length, 1, 'one payment, for the smallest pack')

    const stock = await runStep(page, 'credits-stock')
    assert.equal(lineOf(stock, 'packs redeemed: '), '500 credits')
    // Over 500 credits in the Profiles folder: the largest stock, 100 pieces (inside/stock.ts, MAX_SIZE).
    assert.equal(lineOf(stock, 'pieces bought: '), '100')
    assert.equal(lineOf(stock, `pieces at ${HOST}: `), '100')
    assert.equal(lineOf(stock, 'buys under way: '), '0; payments not yet redeemed: 0')
    assert.equal(lineOf(await runStep(page, 'credits-stock'), 'pieces bought: '), '0', 'above half its size: not due')
    assert.equal(millionthsIn(await runStep(page, 'credits-balance'), profiles), before + 500_000_000 - 5_000_000, 'the pack in, a hundred pieces out')
    const market = await runStep(page, 'credits-start')
    assert.equal(lineOf(market, 'verification proofs in its start: '), '1', 'its face proof, in the same request as its first profile entry')
    assert.equal(lineOf(market, 'funded with: '), '0.1 credits', 'its host asked: the pieces its first profile entry and its proof cost at its rates')
    const left = millionthsIn(market, `its balance at ${HOST}: `)
    assert.ok(left > 0 && left < 10_000, `the pieces, less its first profile entry and its proof: ${left}`)
    assert.equal(lineOf(market, `pieces at ${HOST}: `), '98')
    const marketAgain = await runStep(page, 'credits-start')
    assert.deepEqual([lineOf(marketAgain, 'funded with: '), lineOf(marketAgain, 'verification proofs in its start: ')], ['nothing', '1'], 'started before: given back, with the proof it holds')
    assert.equal(lineOf(await runStep(page, 'credits-show'), `pieces at ${HOST}: `), '98')
    const funded = await runStep(page, 'credits-fund')
    assert.equal(lineOf(funded, 'added: '), '0.1 credits', 'two pieces, into the market profile')
    assert.equal(millionthsIn(funded, `its balance at ${HOST}: `), left + 100_000)
    assert.equal(lineOf(funded, `pieces at ${HOST}: `), '96')

    // Listings, in a market profile of the shapes' own, started from the stock: its fields the format's ask, in its order and words, each with when it applies.
    const SELLER = 'goods-selling/seller'
    await page.fill('#credits-label', SELLER)
    assert.equal(lineOf(await runStep(page, 'credits-start'), `pieces at ${HOST}: `), '94')
    await page.selectOption('#listing-label', SELLER)
    const sellerAsks = listingFields(SELLER)
    assert.deepEqual(await page.$$eval('#listing-fields label', (ls) => ls.map((l) => l.textContent)), sellerAsks.map((f) => f.question), "the format's ask, in its order and words")
    assert.equal(await page.getAttribute('#listing-field-title', 'placeholder'), sellerAsks.find((f) => f.name === 'title')!.takes)
    // Beside a question, when it applies, from the format's when, in its labels; none where it always does.
    assert.equal(await page.locator('#listing-fields .when').count(), sellerAsks.filter((f) => f.when).length)
    assert.equal(await page.textContent('#listing-when-shipTo'), 'only when Delivery includes Shipped')
    assert.equal(await page.textContent('#listing-when-age'), 'only when Kind is Clothes and Made for includes Children')
    assert.equal(await page.$('#listing-when-title'), null)

    // The test page posts a photo as picked: one that says where it was taken is refused by the write, in words of its own, with nothing sent.
    await page.fill('#listing-field-title', 'A blue coat')
    await page.selectOption('#listing-field-condition', 'good')
    await page.fill('#listing-field-price', '{"amount":"20","currency":"EUR"}')
    await page.setInputFiles('#listing-field-photos', { name: 'coat.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(withBlocks(jpegOf(60_000), exifWithPlace())) })
    const writesAsPicked = sent.filter((r) => !r.startsWith('GET ')).length
    const placeRefused = await runStep(page, 'listing-post', true)
    assert.equal(placeRefused.at(-1), 'ERROR PhotoRefused: This photo cannot go in a public listing: it still carries more than the picture: Exif, with where it was taken. Nothing was sent or paid.', placeRefused.join('\n'))
    assert.equal(sent.filter((r) => !r.startsWith('GET ')).length, writesAsPicked, 'nothing sent')

    // Posted with a photo of nothing but its picture, the stock funding what the write needs where the host refuses it: the entry and its file, at the host's rates, one piece.
    const photo = jpegOf(60_000)
    const sha256 = fileOf(photo, 'image/jpeg').sha256
    await page.setInputFiles('#listing-field-photos', { name: 'coat.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo) })
    const posted = await runStep(page, 'listing-post')
    const listingId = lineOf(posted, 'listing id: ')!
    assert.match(listingId, /^[0-9a-f]{32}$/, 'a random id')
    assert.equal(await page.inputValue('#listing-id'), listingId, 'kept in its input, so posting again is a change')
    assert.equal(lineOf(posted, 'written at: '), `listing/${listingId}, with 1 file`)
    assert.equal(lineOf(posted, 'funded with: '), '0.05 credits')
    assert.ok(sent.includes(`PUT ${HOST}/v1/files/${sha256}`), 'the photo sent as a file')
    const listed = await runStep(page, 'listing-list')
    assert.equal(lineOf(listed, 'listings: '), '1')
    assert.match(lineOf(listed, `${listingId}, `)!, /^\d{4}-\d\d-\d\dT[\d:.]+Z: fits$/)
    assert.deepEqual(JSON.parse(lineOf(listed, '  {')!.replace(/^/, '{')), { title: 'A blue coat', photos: [sha256], condition: 'good', price: { amount: '20', currency: 'EUR' } })
    assert.equal(lineOf(listed, '  60000 bytes, '), `image/jpeg, from ${HOST}, its hash checked`, 'the photo read back by its hash')

    // Changed: the same id written again, paid from what is left. Refused in the format's words, with nothing sent. Removed: a delete, free over a live entry.
    await page.fill('#listing-field-title', 'A green coat')
    const changed = await runStep(page, 'listing-post')
    assert.equal(lineOf(changed, 'listing id: '), listingId)
    assert.equal(lineOf(changed, 'funded with: '), 'nothing')
    assert.equal(JSON.parse(lineOf(await runStep(page, 'listing-list'), '  {')!.replace(/^/, '{')).title, 'A green coat')
    await page.fill('#listing-field-price', '{"amount":"twenty","currency":"EUR"}')
    const writes = sent.filter((r) => !r.startsWith('GET ')).length
    const refusedListing = await runStep(page, 'listing-post', true)
    assert.match(refusedListing.at(-1)!, /^ERROR ListingRefused: This listing does not fit: .*price.*\.$/, refusedListing.join('\n'))
    assert.equal(sent.filter((r) => !r.startsWith('GET ')).length, writes, 'nothing sent')
    const removed = await runStep(page, 'listing-remove')
    assert.equal(lineOf(removed, 'removed: '), `listing/${listingId}`)
    assert.equal(lineOf(removed, 'funded with: '), 'nothing')
    assert.equal(lineOf(await runStep(page, 'listing-list'), 'listings: '), '0')
    assert.equal(lineOf(await runStep(page, 'credits-show'), `pieces at ${HOST}: `), '93')

    // A review, a report and a handshake each carry or are a handshake signed by a main key, some 23,000
    // characters, and take several pieces between them: should they run the stock down to half its size, its
    // refill, due at a random time in the next hour (refillDelay), is made due at once, so the seller's own
    // start below is not left waiting. Math.random is put back after the seller's handshake.
    await page.evaluate(() => {
      const w = globalThis as unknown as { realRandom?: () => number }
      w.realRandom = Math.random
      Math.random = () => 0
    })
    // Reviews and reports: a buyer, in Node, starts a conversation with the seller's folder and gives it a handshake.
    await page.selectOption('#feedback-label', SELLER)
    const seller = lineOf(await runStep(page, 'feedback-read'), "this profile's folder: ")!
    const buyer = await buyerDeal(s.hosts, seller)

    // The page reads it holding; a review and a report written carrying it, both about the buyer by folder, with no proof to name a profile id.
    const conversations = await runStep(page, 'feedback-read')
    assert.equal(lineOf(conversations, 'conversations: '), '1')
    assert.equal(lineOf(conversations, '0: with '), `${buyer}, 2 messages`)
    assert.ok(conversations.some((l) => /^ {2}message \d+, from them: a handshake that holds$/.test(l)), conversations.join('\n'))
    assert.match(lineOf(conversations, '  the last that holds from them: ')!, /^dated \d{4}-\d\d-\d\dT[\d:.]+Z$/)
    const reviewAt = `review/${feedbackId(buyer)}`
    await page.fill('#feedback-number', '0')
    await page.fill('#feedback-score', '9.5')
    await page.fill('#feedback-text', 'Quick and kind.')
    await page.fill('#feedback-listing', JSON.stringify({ folder: seller, id: listingId }))
    const review = await runStep(page, 'feedback-review')
    assert.equal(lineOf(review, 'written at: '), reviewAt)
    assert.equal(lineOf(review, 'about: '), JSON.stringify({ folder: buyer }))
    assert.equal(lineOf(review, 'carrying the handshake dated: '), lineOf(conversations, '  the last that holds from them: dated '))
    // It carries the buyer's handshake, signed by a main key, some 23,000 characters: more than the seller's balance holds, so the stock funds the rest.
    assert.equal(lineOf(review, 'funded with: '), '0.1 credits', 'the stock funds what the balance does not cover')
    await page.fill('#feedback-text', 'Asked to pay outside Forest.')
    const report = await runStep(page, 'feedback-report')
    assert.equal(lineOf(report, 'written at: '), `report/${feedbackId(buyer)}`)
    assert.equal(lineOf(report, 'about: '), JSON.stringify({ folder: buyer }))

    // Listed, each fitting; the review removed, then removed again with nothing written.
    const mine = await runStep(page, 'feedback-list')
    assert.equal(lineOf(mine, 'reviews: '), '1')
    assert.equal(lineOf(mine, 'reports: '), '1')
    assert.deepEqual(mine.filter((l) => l.startsWith(`about ${buyer}, `)).map((l) => l.replace(/, [\d:.TZ-]+: /, ', at: ')), [`about ${buyer}, at: fits`, `about ${buyer}, at: fits`])
    const bodies = mine.filter((l) => l.startsWith('  {')).map((l) => JSON.parse(l) as Record<string, unknown>)
    assert.deepEqual(bodies.map((b) => Object.keys(b).sort()), [['handshake', 'listing', 'score', 'subject', 'text'], ['handshake', 'subject', 'text']], 'the review, then the report')
    assert.deepEqual(bodies.map((b) => [b.subject, b.text]), [[{ folder: buyer }, 'Quick and kind.'], [{ folder: buyer }, 'Asked to pay outside Forest.']])
    assert.deepEqual([bodies[0]!.score, bodies[0]!.listing], ['9.5', { folder: seller, id: listingId }])
    await page.fill('#feedback-folder', buyer)
    await page.selectOption('#feedback-kind', 'review')
    assert.equal(lineOf(await runStep(page, 'feedback-remove'), 'removed: '), reviewAt)
    assert.equal(lineOf(await runStep(page, 'feedback-remove'), 'removed: '), `${reviewAt}, which was removed already`)
    const afterRemoval = await runStep(page, 'feedback-list')
    assert.equal(lineOf(afterRemoval, 'reviews: '), '0')
    assert.equal(lineOf(afterRemoval, 'reports: '), '1')

    // The seller gives a handshake back, and starts a conversation of its own with the buyer, from the stock: no handshake from the buyer there, so a review in it is refused, with nothing written.
    assert.match(lineOf(await runStep(page, 'feedback-give'), 'given as message: ')!, /^\d+$/)
    await page.evaluate(() => {
      const w = globalThis as unknown as { realRandom?: () => number }
      Math.random = w.realRandom!
    })
    const afterGive = await runStep(page, 'credits-show')
    const refill = await runStep(page, 'credits-stock')
    const refilled = Number(lineOf(refill, `pieces at ${HOST}: `))
    assert.ok(refilled >= 3, `enough pieces for a start: after the handshake\n${afterGive.join('\n')}\nthen the refill\n${refill.join('\n')}`)
    assert.equal(lineOf(await runStep(page, 'feedback-start'), 'started at: '), HOST)
    const both = await runStep(page, 'feedback-read')
    assert.equal(lineOf(both, 'conversations: '), '2')
    const fresh = both.map((l) => /^(\d+): with (\S+), 1 message$/.exec(l)).find((m) => m?.[2] === buyer)
    assert.ok(fresh, both.join('\n'))
    await page.fill('#feedback-number', fresh[1]!)
    // The conversation and the folders are read, as POSTs; no entry is written.
    const entryWrites = () => sent.filter((r) => r === `POST ${HOST}/v1/entries`).length
    const writesBefore = entryWrites()
    const none = await runStep(page, 'feedback-review', true)
    assert.equal(none.at(-1), 'ERROR FeedbackRefused: This is not written: no handshake from them holds, and a review without one would not count.')
    assert.equal(entryWrites(), writesBefore, 'nothing written')

    assert.equal(lineOf(await runStep(page, 'credits-show'), `pieces at ${HOST}: `), String(refilled - 3), 'three for the conversation the seller started, none for the rest')
    const creditsKept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('forest-test/credits/')).map((k) => localStorage.getItem(k)!))
    assert.equal(creditsKept.length, 1, 'one text, for the seed in use')
    assert.match(creditsKept[0]!, /^[A-Za-z0-9_-]+$/, 'locked')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('a check Didit refused uses the free try; Forget this run says what is lost, then clears it; a check asked for then is refused, and the page says plainly the verifier holds no face signature', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await readAndTick(page)
    const sessionId = await openCheck(page)
    s.verifier.face(sessionId, 'bea', 'Declined')
    await open('app.forest.foundation', page)
    const refused = await runStep(page, 'run-finish', true)
    assert.ok(refused.some((l) => l.startsWith('ERROR VerifierSaid ')) && !refused.some((l) => l.includes('not_approved')), refused.join('\n'))
    assert.deepEqual(Object.keys(await keptOn(page)).sort(), ['check', 'passkey'], 'nothing kept is dropped by a refusal')

    const asked = await runStep(page, 'run-forget')
    assert.deepEqual(asked, [
      'tap again within 10 seconds to forget this run; this device then loses:',
      '- the check under way: this device can no longer finish it',
      'nothing changes at the verifier or the host',
    ])
    assert.equal(await page.textContent('#run-forget'), 'Tap again to forget this run')
    assert.deepEqual(Object.keys(await keptOn(page)).sort(), ['check', 'passkey'], 'nothing forgotten on one press')
    assert.deepEqual(await runStep(page, 'run-forget'), ['forgotten: nothing of a run is kept on this device'])
    assert.equal(await page.textContent('#run-forget'), 'Forget this run')
    assert.deepEqual(await keptOn(page), {})
    assert.equal(await nextStep(page), NOTHING_KEPT)

    await readAndTick(page)
    const opened = await runStep(page, 'run-open')
    for (const line of ['the verifier opened no face check: VerifierSaid face_tries_used', 'it holds no face signature for this person: nothing is kept, and the run ends here']) {
      assert.ok(opened.includes(line), opened.join('\n'))
    }
    assert.ok(!opened.some((l) => l.includes('has a face check')), opened.join('\n'))
    assert.deepEqual(await keptOn(page), {})
    assert.deepEqual(await runStep(page, 'run-forget'), ['nothing of a run is kept on this device'])
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('anywhere but the app’s own page the run opens no check: the verifier sends no one back there, and the page says why, keeping nothing', async () => {
  const s = await services()
  const d = await withPasskey('localhost')
  const { page } = d
  try {
    await readAndTick(page)
    const opened = await runStep(page, 'run-open', true)
    assert.ok(
      opened.some((l) => l.startsWith(`the verifier sends no one back to http://localhost:${port}: a face check opens only from https://app.forest.foundation/test, since `)),
      opened.join('\n'),
    )
    assert.ok(opened.includes('nothing is kept'), opened.join('\n'))
    assert.ok(opened.includes('ERROR VerifierSaid bad_return_url: The verifier answered bad_return_url.'), opened.join('\n'))
    assert.deepEqual(await keptOn(page), {})
    assert.equal(page.url(), at('localhost', '/test'), 'no check page gone to')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

/** The ID check's line naming its next step. */
const nextId = async (page: Page) => (await page.textContent('#id-next'))!.replace(/^Next: /, '')
/** What the ID check keeps on the device, by name, as it is kept. */
const idKeptOn = (page: Page) => keptOn(page, 'forest-test/id/')
const ID_NONE = '1, read the verifier, pick a country and a way, then 2, pay. Nothing is kept from an ID check.'
const TRIES_LOCKED = 'Its tries left show once a step here has asked for its passkey.'
const ID_OPEN = `3, open the check and go to its page. ${TRIES_LOCKED}`
const ID_FINISH = `4, finish the check once it is done on its page. ${TRIES_LOCKED}`
const ID_FINISHED = '5, redeem the gift, and 6, keep the signatures.'
/** How many ID checks the page opened at the verifier. */
const idOpened = () => sent.filter((r) => r === `POST ${VERIFIER}/id/session`).length
/** Everything in the browser's storage, each key and its value, as one text. */
const storedOn = (page: Page) => page.evaluate(() => [localStorage, sessionStorage].flatMap((at) => Object.keys(at).map((k) => `${k}=${at.getItem(k)}`)).join('\n'))

/**
 * What the ID check keeps in the clear: `next`, the step that is next, and its passkey's id and kind,
 * which this device's list of its passkeys holds anyway; all else locked, a base64url text. A value
 * kept in the clear would show its JSON quotes, which base64url has none of.
 */
async function onlyTheStepInTheClear(page: Page, next: string, secrets: [string, string][]) {
  const kept = await idKeptOn(page)
  assert.equal(kept.next, next)
  assert.deepEqual(Object.keys(kept.passkey).sort(), ['id', 'kind'])
  for (const [name, value] of Object.entries(kept)) if (name !== 'next' && name !== 'passkey') assert.match(value, /^[\w-]+$/, `${name} is kept locked`)
  const stored = await storedOn(page)
  for (const [what, value] of secrets) assert.ok(!stored.includes(value), `${what} is kept in the clear`)
}

/** The first run through on `page`, as `person`: its face signature kept, the Profiles folder started with its gift. The path it kept the signature at. */
async function firstRunThrough(page: Page, verifier: Verifier, person: string) {
  await readAndTick(page)
  verifier.face(await openCheck(page), person)
  await open('app.forest.foundation', page)
  for (const step of ['run-finish', 'run-redeem', 'run-start']) await runStep(page, step)
  return lineOf(await runStep(page, 'run-keep'), 'kept in the Profiles folder at: ')!
}

/** Step 1 read, `country` and the photo way picked, and both lines ticked: its lines. */
async function readAndPick(page: Page, country = 'GBR') {
  const read = await runStep(page, 'id-read')
  await page.selectOption('#id-country', country)
  await page.selectOption('#id-way', 'photo')
  await page.check('#id-agree')
  await page.check('#id-cancel-right')
  return read
}

/** Step 2 pressed, which goes to Stripe's page: its Checkout Session's id, which the stand-in pays by unless `paid` is false. */
async function payOnStripe(page: Page, verifier: Verifier, paid = true) {
  await Promise.all([page.waitForURL(`${ID_STRIPE_PAGE}/**`), page.click('#id-pay')])
  const checkout = new URL(page.url()).pathname.split('/').at(-1)!
  if (paid) verifier.pay(checkout)
  return checkout
}

/** A check opened by step 3, which goes to its page; there, passed as `person`, or as `how` says; then the test page opened afresh, with what Didit adds to the address. */
async function takeCheck(page: Page, verifier: Verifier, person: string, how?: Parameters<Verifier['id']>[2]) {
  const sessionId = await openCheck(page, '#id-open')
  verifier.id(sessionId, person, how)
  await open('app.forest.foundation', page, `/test?verificationSessionId=${sessionId}&status=${how?.risks ? 'Declined' : 'Approved'}`)
  return sessionId
}

test('the ID check: a country and a way picked, paid on Stripe’s page, the check taken, its signatures and its gift of 100 credits, nothing of it kept in the clear but the step, and the price taken', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    assert.equal(await nextId(page), ID_NONE)
    const unread = await runStep(page, 'id-pay', true)
    assert.deepEqual(unread, ['Read the verifier first (1), then tick both lines under its texts: nothing is paid before.'])

    const read = await runStep(page, 'id-read')
    assert.match(lineOf(read, 'read the verifier took ')!, /ms$/)
    assert.equal(lineOf(read, 'name: '), 'verifier.forest.foundation')
    assert.equal(lineOf(read, 'for sale: '), '$5.00, for 3 tries')
    assert.ok(read.includes("Stripe is in test mode: no card is charged, and Stripe's test card pays: 4242 4242 4242 4242, any date ahead, any CVC"), read.join('\n'))
    assert.equal(lineOf(read, 'gift: '), `100 credits for a new ID signature, 100 for a new strong one, at ${HOST}`)
    assert.match(lineOf(read, "the strong way's countries: ")!, /^ARG, BEL, BRA, .*, ZAF \(1 try\)/)
    assert.equal(await page.textContent('#id-consent'), s.offer.consent)
    assert.equal(await page.textContent('#id-agree-text'), s.offer.agree)
    assert.equal(await page.textContent('#id-cancel-right-text'), s.offer.id.cancelRight)

    // Every country, photo anywhere, strong where the verifier lists the country; reading again keeps the way picked.
    assert.equal(await page.locator('#id-country option').count(), 250, 'the 249 countries of ISO 3166-1, and none picked')
    const ways = () => page.locator('#id-way option').allTextContents()
    await page.selectOption('#id-country', 'ARG')
    assert.deepEqual(await ways(), ['photo: a photo of the document', 'strong: the photo, then the register, arg_renaper'])
    await page.selectOption('#id-way', 'strong')
    await runStep(page, 'id-read')
    assert.deepEqual([await page.inputValue('#id-country'), await page.inputValue('#id-way')], ['ARG', 'strong'], 'the way picked kept')
    await page.selectOption('#id-country', 'EST')
    assert.deepEqual(await ways(), ['photo: a photo of the document', 'strong: the photo, then an identity app: smart_id, mobile_id'])
    await page.selectOption('#id-country', '')
    await page.check('#id-agree')
    await page.check('#id-cancel-right')
    assert.deepEqual(await runStep(page, 'id-pay', true), ['Pick the country of your document first: nothing is paid before.'])
    await page.selectOption('#id-country', 'GBR')
    assert.deepEqual(await ways(), ['photo: a photo of the document'])

    const asked = d.asked
    const checkout = await payOnStripe(page, s.verifier)
    assert.equal(d.asked, asked, 'the seed held since the passkey was made: nothing asked')
    assert.equal(s.verifier.hold(checkout), 'held')
    const payment = (JSON.parse(answered.findLast((a) => a.path === '/id/payment')!.body) as { payment: string }).payment

    // Back from Stripe's page, on a fresh page: the step in the clear, the payment and the choice locked.
    await open('app.forest.foundation', page)
    assert.equal(await nextId(page), ID_OPEN)
    assert.equal(await page.textContent('#id-passkey'), '', 'the ID check uses the passkey in use')
    assert.deepEqual(Object.keys(await idKeptOn(page)).sort(), ['next', 'passkey', 'run'])
    await onlyTheStepInTheClear(page, 'open', [
      ['the payment', payment],
      ['the way', '"photo"'],
      ['the country', '"GBR"'],
    ])
    assert.deepEqual(await runStep(page, 'id-pay', true), ['This device keeps an ID check. Next: 3, open the check and go to its page. To pay for a new one, cancel this one first.'])

    const sessionId = await takeCheck(page, s.verifier, 'ida')
    assert.equal(d.asked, asked + 1, 'step 3 asked for the passkey, to open what is kept')
    assert.equal(page.url(), at('app.forest.foundation', '/test'), 'what the check’s page added to the address dropped')
    assert.equal(await nextId(page), ID_FINISH)

    const finished = await runStep(page, 'id-finish')
    assert.equal(d.asked, asked + 2, 'the passkey asked on the tap')
    assert.match(lineOf(finished, 'finish the check took ')!, /ms$/)
    const signed = finished.filter((l) => l.startsWith('signature: '))
    assert.equal(signed.length, 2, finished.join('\n'))
    assert.match(signed[0]!, /^signature: by the face key, for this person's number, with \d+ facts$/)
    assert.match(signed[1]!, /^signature: by the ID key, for this person's number, with \d+ facts$/)
    assert.equal(lineOf(finished, 'gift: '), `a ticket for ${HOST}`)
    assert.ok(finished.includes('kept on this device, locked: the signatures with their facts lists, and the gift; the check under way removed'), finished.join('\n'))
    assert.equal(await nextId(page), ID_FINISHED)
    assert.equal(s.verifier.hold(checkout), 'taken', 'its price taken, as the check gave a new signature')

    // Nothing in the browser's storage holds the check or what it gave back in the clear.
    assert.deepEqual(Object.keys(await idKeptOn(page)).sort(), ['finished', 'next', 'passkey'], 'the check under way removed once its finish is kept')
    const answer = JSON.parse(answered.findLast((a) => a.path === '/id/signature')!.body) as { face: VerifierSignature; id: VerifierSignature; gift: { ticket: string } }
    await onlyTheStepInTheClear(page, 'redeem', [
      ['the payment', payment],
      ['the session', sessionId],
      ["the person's number", answer.id.number],
      ['the face signature', answer.face.signature],
      ['the ID signature', answer.id.signature],
      ['the ticket', answer.gift.ticket],
      ...answer.id.factList!.map((f): [string, string] => [`the fact ${f.name}`, JSON.stringify(f.value)]),
      ...answer.id.factList!.map((f): [string, string] => [`the salt of ${f.name}`, f.salt]),
      ...answer.id.factList!.map((f): [string, string] => [`the facts list, by the name ${f.name}`, `"${f.name}"`]),
    ])

    // Cancel, once the check finished: nothing to cancel, nothing asked, nothing changed.
    assert.deepEqual(await runStep(page, 'id-cancel'), [`nothing to cancel: the check finished, which ended its payment. Next: ${ID_FINISHED}`])

    // This person has no first run: their Profiles folder is not started, so keeping waits for it.
    await open('app.forest.foundation', page)
    const early = await runStep(page, 'id-keep', true)
    assert.ok(early.includes("what you can do: try again once the Profiles folder is started: the first run's 5 starts it"), early.join('\n'))
    assert.ok(early.some((l) => l.startsWith('ERROR NotStarted')), early.join('\n'))
    assert.equal(await nextId(page), ID_FINISHED, 'nothing kept is dropped')
    const redeemed = await runStep(page, 'id-redeem')
    assert.equal(lineOf(redeemed, 'added: '), '100 credits')
    assert.equal(await nextId(page), '6, keep the signatures.')
    assert.deepEqual(await runStep(page, 'id-redeem'), ['No gift is kept on this device. Next: 6, keep the signatures.'])
    assert.equal(lineOf(await runStep(page, 'run-start'), 'taken by: '), HOST, 'started with the ID check’s gift')

    const kept = await runStep(page, 'id-keep')
    const paths = lineOf(kept, 'kept in the Profiles folder at: ')!.split(', ')
    assert.equal(paths.length, 2)
    for (const path of paths) assert.match(path, /^signature\/[0-9a-f]{32}$/)
    assert.ok(kept.includes('the ID check ends: nothing of it is kept on this device now'), kept.join('\n'))
    assert.deepEqual(await idKeptOn(page), {}, 'nothing kept once the signatures are')
    assert.equal(await nextId(page), ID_NONE)
    assert.equal(lineOf(await runStep(page, 'run-show'), 'the verifier holds: '), 'a face signature yes, ID signatures 1, strong ones 0')
    assert.deepEqual(await runStep(page, 'id-cancel'), ['no ID check is kept on this device: nothing to cancel'])
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('the page closed after paying, before the check: opened again, the payment and the choice are there, and the check opens on them, the passkey asked, and passes', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await readAndPick(page, 'GBR')
    const checkout = await payOnStripe(page, s.verifier)
    // Closed: nothing of the page is left, nor the seed it held. Opened again in the same tab, as
    // Chrome's virtual authenticator stays with the tab it was made in, its PRF secret with it.
    await page.goto('about:blank')
    await open('app.forest.foundation', page)
    assert.equal(await nextId(page), ID_OPEN)
    const asked = d.asked
    // Opened on GBR, as picked before paying: on any other country Didit's GBR passport would be wrong_country.
    await takeCheck(page, s.verifier, 'ines')
    const finished = await runStep(page, 'id-finish')
    assert.equal(d.asked, asked + 2, 'the passkey asked by step 3, then on the fresh page by step 4')
    assert.equal(finished.filter((l) => l.startsWith('signature: ')).length, 2, finished.join('\n'))
    assert.equal(s.verifier.hold(checkout), 'taken')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('a check refused leaves its payment good for another, the tries left said; the next passes, and its signatures are kept before its gift is redeemed', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await firstRunThrough(page, s.verifier, 'ivo')
    await readAndPick(page)
    const checkout = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    const first = await takeCheck(page, s.verifier, 'ivo', { risks: ['IMAGE_TOO_BLURRY'] })
    const refused = await runStep(page, 'id-finish', true)
    assert.ok(refused.includes('ERROR VerifierSaid id_unclear: The verifier answered id_unclear.'), refused.join('\n'))
    assert.ok(refused.includes('what you can do: start a new check: open one (3) and take it again; this payment has 2 tries left'), refused.join('\n'))
    assert.equal(await nextId(page), '3, open the check and go to its page. This payment has 2 tries left for the photo way and GBR.')
    assert.equal(s.verifier.hold(checkout), 'held', 'its price not taken')

    const second = await takeCheck(page, s.verifier, 'ivo')
    assert.notEqual(second, first, 'a new check')
    const finished = await runStep(page, 'id-finish')
    const signed = finished.filter((l) => l.startsWith('signature: '))
    assert.equal(signed.length, 1, 'no face signature: the first run gave this number one')
    assert.match(signed[0]!, /^signature: by the ID key, for this person's number, with \d+ facts$/)
    assert.equal(s.verifier.hold(checkout), 'taken')

    // Keeping waits on no gift: the signatures kept, the gift kept alone till it is redeemed.
    const kept = await runStep(page, 'id-keep')
    assert.equal(lineOf(kept, 'kept in the Profiles folder at: ')!.split(', ').length, 1)
    assert.ok(kept.includes('the gift is not redeemed yet: this device keeps it alone, locked; redeem it (5)'), kept.join('\n'))
    assert.equal(await nextId(page), '5, redeem the gift: the signatures are kept.')
    assert.deepEqual(await runStep(page, 'id-keep'), ['The signatures are kept already. Next: 5, redeem the gift: the signatures are kept.'])
    const redeemed = await runStep(page, 'id-redeem')
    assert.equal(lineOf(redeemed, 'added: '), '100 credits')
    assert.ok(redeemed.includes('the ID check ends: nothing of it is kept on this device now'), redeemed.join('\n'))
    assert.deepEqual(await idKeptOn(page), {})
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('a check passed at Didit: step 3 refused, no check opened and no try used, and Back to the check’s page; its finish’s answer lost, then over an hour later session_used, and the signatures the verifier holds kept instead', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    const face = await firstRunThrough(page, s.verifier, 'ola')
    await readAndPick(page)
    const checkout = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    const sessionId = await takeCheck(page, s.verifier, 'ola')

    const opened = idOpened()
    assert.deepEqual(await runStep(page, 'id-open'), [
      "A check is open, and it may have passed: opening another would delete it at Didit and use a try. Go back to its page (Back to the check's page), then finish it (4).",
    ])
    assert.ok(await page.isVisible('#id-back'), 'the way back to its page')
    await Promise.all([page.waitForURL(`${CHECK_PAGE}/**`), page.click('#id-back')])
    assert.equal(new URL(page.url()).pathname.split('/').at(-1), sessionId, 'its own page')
    assert.equal(idOpened(), opened, 'no check opened')
    await open('app.forest.foundation', page)

    // The finish's answer lost on its way back: the verifier signed, and the page never heard.
    await page.route(`${VERIFIER}/id/signature`, async (route) => {
      await route.fetch({ url: `${s.verifier.address}/id/signature` })
      await route.abort('connectionreset')
    })
    const lost = await runStep(page, 'id-finish', true)
    await page.unroute(`${VERIFIER}/id/signature`)
    assert.ok(lost.includes('what you can do: try again: no answer came'), lost.join('\n'))
    assert.equal(await nextId(page), '4, finish the check once it is done on its page. This payment has 2 tries left after this one.')
    assert.equal(s.verifier.hold(checkout), 'taken', 'the verifier signed: the price taken')

    s.verifier.later(61 * 60_000)
    const late = await runStep(page, 'id-finish', true)
    for (const line of [
      'ERROR VerifierSaid session_used: The verifier answered session_used.',
      "kept on this device, locked, from what the verifier holds for this person's number: 1 ID or strong signature and the face one",
      "gone: their facts lists and the gift, which came only with the check's answer, and the verifier gives that again only within the hour after it signed",
      'what you can do: keep the signatures (6)',
    ]) {
      assert.ok(late.includes(line), late.join('\n'))
    }
    assert.equal(await nextId(page), '6, keep the signatures.')
    assert.deepEqual(Object.keys(await idKeptOn(page)).sort(), ['finished', 'next', 'passkey'])

    const kept = await runStep(page, 'id-keep')
    const paths = lineOf(kept, 'kept in the Profiles folder at: ')!.split(', ')
    assert.equal(paths.length, 2)
    assert.ok(paths.includes(face), 'the face signature kept once, by the first run')
    assert.ok(kept.includes('the ID check ends: nothing of it is kept on this device now'), kept.join('\n'))
    assert.equal(lineOf(await runStep(page, 'run-show'), 'the verifier holds: '), 'a face signature yes, ID signatures 1, strong ones 0')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('a check asked for after its time is over: check_ended, the page says it ended, its price not taken, and that a new one starts with a new payment, naming no time; the payment over and the check gone, and Cancel releases it', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await firstRunThrough(page, s.verifier, 'una')
    await readAndPick(page)
    const checkout = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    await takeCheck(page, s.verifier, 'una')

    s.verifier.later(ID_CHECK_FOR_MS)
    const ended = await runStep(page, 'id-finish', true)
    for (const line of [
      'ERROR VerifierSaid check_ended: The verifier answered check_ended.',
      'what you can do: start a new check: this check ended, and its price was not taken; a new one starts with a new payment: cancel this one, then pay for a new one (2)',
    ]) {
      assert.ok(ended.includes(line), ended.join('\n'))
    }
    assert.ok(!ended.some((l) => /\b(hours?|minutes?|days?)\b/.test(l)), 'no time of the verifier named')
    assert.equal(await nextId(page), 'Cancel this ID check: its payment opens no check any more. Then 2, pay for a new one.')
    assert.equal(s.verifier.hold(checkout), 'held', 'its price not taken')

    const cancelled = await runStep(page, 'id-cancel')
    assert.ok(cancelled.includes('cancelled: its hold at Stripe is released, and its price is not taken'), cancelled.join('\n'))
    assert.equal(s.verifier.hold(checkout), 'cancelled')
    assert.deepEqual(await idKeptOn(page), {})
    assert.equal(await nextId(page), ID_NONE)
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('known_name, the name and birth date of a person counted before whose face is no longer held, is not final: the payment keeps its tries for another document', async () => {
  const s = await services()
  // Ada, counted before on a seed of her own, her ID check taken in Node; then she deleted her face,
  // at once: the verifier holds none of it.
  const offer = await readVerifier(s.verifier.address, { name: new URL(VERIFIER).host })
  const ada = newSeed()
  const returnUrl = at('app.forest.foundation', '/test')
  const paid = await payIdCheck(ada, offer, { returnUrl })
  s.verifier.pay(paid.check.payment)
  const { check } = await openIdCheck(offer, paid.check, { way: 'photo', country: 'GBR', returnUrl })
  s.verifier.id(check.sessionId!, 'ada', { document: doc('Lovelace') })
  await finishIdCheck(ada, offer, check)
  assert.equal((await deleteFace(ada, offer)).state, 'done')

  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await readAndPick(page)
    const checkout = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    await takeCheck(page, s.verifier, 'ada', { document: doc('Lovelace', { document_number: 'DL0000001' }) })
    const refused = await runStep(page, 'id-finish', true)
    assert.ok(refused.includes('ERROR VerifierSaid known_name: The verifier answered known_name.'), refused.join('\n'))
    assert.ok(
      refused.includes(
        'what you can do: start a new check: the name and birth date on this document match a person counted before, whose face the verifier no longer holds; another document may pass, as one that shows a national number tells two people apart: open one (3) with it; this payment has 2 tries left',
      ),
      refused.join('\n'),
    )
    assert.equal(await nextId(page), '3, open the check and go to its page. This payment has 2 tries left for the photo way and GBR.')
    assert.equal(s.verifier.hold(checkout), 'held', 'the payment not ended')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('Cancel releases a payment held and forgets the ID check, one never paid too; Forget this check says what is lost, then clears it, leaving the hold to the verifier', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await readAndPick(page)
    const checkout = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    const cancelled = await runStep(page, 'id-cancel')
    assert.match(lineOf(cancelled, 'cancel the payment took ')!, /ms$/)
    assert.ok(cancelled.includes('cancelled: its hold at Stripe is released, and its price is not taken'), cancelled.join('\n'))
    assert.ok(cancelled.includes('the ID check is forgotten on this device'), cancelled.join('\n'))
    assert.equal(s.verifier.hold(checkout), 'cancelled')
    assert.deepEqual(await idKeptOn(page), {})
    assert.equal(await nextId(page), ID_NONE)

    // Back from Stripe's page without paying.
    await readAndPick(page)
    await payOnStripe(page, s.verifier, false)
    await open('app.forest.foundation', page)
    const unpaid = await runStep(page, 'id-cancel')
    assert.ok(unpaid.includes('nothing to cancel: this payment holds no money at Stripe (not_paid)'), unpaid.join('\n'))
    assert.ok(unpaid.includes('the ID check is forgotten on this device'), unpaid.join('\n'))
    assert.deepEqual(await idKeptOn(page), {})

    // Forget this check: the first tap says what is lost, the second clears it.
    await readAndPick(page)
    const held = await payOnStripe(page, s.verifier)
    await open('app.forest.foundation', page)
    assert.deepEqual(await runStep(page, 'id-forget'), [
      'tap again within 10 seconds to forget this check; this device then loses:',
      '- the payment: this device can no longer open a check with it, or cancel it; the verifier cancels its hold later on its own, its price not taken',
      'nothing changes at the verifier, at Stripe or at the host',
    ])
    assert.equal(await page.textContent('#id-forget'), 'Tap again to forget this check')
    assert.deepEqual(Object.keys(await idKeptOn(page)).sort(), ['next', 'passkey', 'run'], 'nothing forgotten yet')
    assert.deepEqual(await runStep(page, 'id-forget'), ['forgotten: nothing of an ID check is kept on this device'])
    assert.deepEqual(await idKeptOn(page), {})
    assert.equal(await nextId(page), ID_NONE)
    assert.equal(s.verifier.hold(held), 'held', 'nothing changed at the verifier')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('anywhere but the app’s own page the ID check is not paid for: the verifier sends no one back there, and the page says why, keeping nothing', async () => {
  const s = await services()
  const d = await withPasskey('localhost')
  const { page } = d
  try {
    await readAndPick(page)
    const paid = await runStep(page, 'id-pay', true)
    assert.ok(paid.some((l) => l.startsWith(`the verifier sends no one back to http://localhost:${port}: an ID check opens only from https://app.forest.foundation/test, since `)), paid.join('\n'))
    assert.ok(paid.includes('nothing is kept'), paid.join('\n'))
    assert.ok(paid.includes('what you can do: nothing more here: an ID check opens only from https://app.forest.foundation/test'), paid.join('\n'))
    assert.deepEqual(await idKeptOn(page), {})
    assert.equal(page.url(), at('localhost', '/test'), 'no Stripe page gone to')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

/** The verification setup's two files, where the page's build put them, named by their contents. */
function verificationSetup(): SetupUrls {
  const files = readdirSync(join(out, 'page', 'setups'))
  const named = (ext: string) => `/setups/${files.find((f) => f.startsWith('verification-') && f.endsWith(ext))!}`
  return { wasm: named('.wasm'), zkey: named('.zkey') }
}

test('a run on several threads whose first proof does not come in its time is ended in the inside’s own worker, and its proof made again on one thread in the same call, the mark set; in time, it is made on them; with no passkey, so WebKit runs it too', async () => {
  const { page, context } = await newDevice()
  try {
    await page.goto(at('localhost', '/harness/harness.html'))
    await page.waitForFunction(() => document.title === 'ready')
    const threads = Math.min(4, await page.evaluate(() => navigator.hardwareConcurrency))
    assert.ok(threads >= 2, `several threads need two cores, and this machine has ${threads}`)
    const workers: string[] = []
    page.on('worker', (worker) => void workers.push(worker.url()))
    const prove = (limit?: number) =>
      page.evaluate(([setup, threads, limit]) => (globalThis as unknown as { proving: Proving }).proving.verification(setup, threads, limit), [verificationSetup(), threads, limit] as const)
    // Checked in Node by the inside's own prover, which ends snarkjs's threads after, so the process can end.
    const checks = async (made: Awaited<ReturnType<typeof prove>>) => assert.ok(await withProver(null, 1, (checker) => checker.check(made.entry, made.folder, made.label)), 'it checks')
    const proverWorkers = () => workers.filter((u) => /\/assets\/prover-worker-[\w-]+\.js$/.test(new URL(u).pathname)).length

    // Cut: no proof comes in 200 ms, time for the worker to start and no more, so the cut is real.
    const cut = await prove(200)
    assert.equal(cut.threads, 1, 'made again on one thread')
    assert.deepEqual(cut.sets, [true, true], 'set while it ran, set again when cut, never cleared')
    assert.equal(proverWorkers(), 2, `a worker on ${threads} threads, ended, then one on one: ${workers.join('\n')}`)
    await checks(cut)

    // In time: with the inside's own time, the run on several threads makes its proof on them.
    workers.length = 0
    const inTime = await prove()
    assert.equal(inTime.threads, threads, `made on ${threads} threads, in ${Math.round(inTime.ms)} ms`)
    assert.ok(inTime.ms < FIRST_PROOF)
    assert.deepEqual(inTime.sets, [true, false])
    // Playwright tells of the workers a worker starts in Chromium alone.
    if (ENGINE === 'chromium') assert.equal(workers.filter((u) => u.startsWith('blob:')).length, threads, 'snarkjs’s threads, started from the inside’s worker')
    await checks(inTime)
  } finally {
    await context.close()
  }
})

/** What the verified profile keeps on the device: the inside's mark, set while a run on several threads is under way. */
const markOn = (page: Page) => page.evaluate(() => localStorage.getItem('forest-test/proving'))

test('a verified profile: refused while its folder is not started, then its proof made in the inside’s worker, on the threads the rule gives, kept in its folder, made once, and read by its folder id with no passkey and checked by a key the page trusts; one thread where the mark is found set', async () => {
  // At localhost, as the proofs page: a worker at app.forest.foundation, taken as secure by a flag
  // alone, has no crypto.subtle, which the keys are made with. The verifier takes this origin too.
  const s = await services([at('localhost', '')])
  const d = await withPasskey('localhost')
  const { page } = d
  const stranger = await newDevice()
  try {
    // The first run, through: the face signature kept in the Profiles folder.
    await readAndTick(page)
    const sessionId = await openCheck(page)
    s.verifier.face(sessionId, 'cy')
    await open('localhost', page, `/test?verificationSessionId=${sessionId}&status=Approved`)
    for (const step of ['run-finish', 'run-redeem', 'run-start', 'run-keep']) await runStep(page, step)

    // Its folder not started: Make says so, as Start does when the host wants credits.
    assert.equal(await page.inputValue('#verified-label'), 'test/verified')
    const unstarted = await runStep(page, 'verified-make', true)
    assert.ok(unstarted.some((l) => l.startsWith("its folder is not started: starting a market profile's folder needs credits")) && unstarted.includes('ERROR NotStarted: No host asked holds this folder.'), unstarted.join('\n'))
    const refusedStart = await runStep(page, 'verified-start', true)
    const folder = lineOf(refusedStart, 'folder id: ')!
    assert.ok(refusedStart.some((l) => l.startsWith("not started: starting a market profile's folder needs credits")) && refusedStart.some((l) => l.startsWith('ERROR NotTaken')), refusedStart.join('\n'))
    await s.hosts.gift(folder)
    assert.ok((await runStep(page, 'verified-start')).includes('started'))

    // Made, in the inside's worker, on the threads the rule gives this device.
    const device = await page.evaluate(() => ({ cores: navigator.hardwareConcurrency, memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory }))
    const threads = device.memory !== undefined && device.memory < 4 ? 1 : Math.min(4, device.cores)
    const workers: string[] = []
    page.on('worker', (worker) => void workers.push(worker.url()))
    let requested = sent.length
    const made = await runStep(page, 'verified-make')
    assert.equal(lineOf(made, 'proves on '), `${threads} thread${threads === 1 ? '' : 's'}: ${threads === 1 ? 'the browser says this device has less than 4 GB of memory' : 'up to four, never more than the cores'}`)
    assert.equal(lineOf(made, 'made and kept: '), `${s.offer.face.key.slice(0, 8)}…`)
    assert.equal(lineOf(made, 'on '), `${threads} thread${threads === 1 ? '' : 's'}`)
    assert.equal(lineOf(made, 'left: '), 'none')
    assert.equal(lineOf(made, 'taken by: '), HOST)
    assert.equal(lineOf(made, 'funded with: '), 'nothing', 'the folder holds credits: nothing funded')
    assert.equal(workers.filter((u) => /\/assets\/prover-worker-[\w-]+\.js$/.test(new URL(u).pathname)).length, 1, workers.join('\n'))
    assert.equal(workers.filter((u) => u.startsWith('blob:')).length, threads === 1 ? 0 : threads, 'snarkjs’s threads, started from the inside’s worker')
    const setups = sent.slice(requested).filter((r) => new URL(r.slice(r.indexOf(' ') + 1)).pathname.startsWith('/setups/'))
    assert.deepEqual(setups.map((r) => new URL(r.slice(4)).pathname.replace(/-[\w-]+\./, '.')).sort(), ['/setups/verification.wasm', '/setups/verification.zkey'], 'the verification setup alone, when first needed')
    assert.equal(sent.slice(requested).filter((r) => r === `POST ${HOST}/v1/entries`).length, 1, 'kept in one write')
    assert.equal(await markOn(page), null, 'the run finished: no mark')

    // Again: it stops at the folder. Nothing made, no worker, nothing fetched, nothing written.
    requested = sent.length
    workers.length = 0
    const again = await runStep(page, 'verified-make')
    assert.equal(lineOf(again, 'made and kept: '), 'none')
    assert.equal(lineOf(again, 'left: '), `${s.offer.face.key.slice(0, 8)}…`)
    assert.equal(workers.length, 0, workers.join('\n'))
    assert.deepEqual(sent.slice(requested).filter((r) => r.includes('/setups/') || r === `POST ${HOST}/v1/entries`), [])
    assert.equal(await page.inputValue('#verified-folder'), folder, 'Make put its folder id where Read takes it')

    // Read in another browser, which holds no passkey: the folder id alone, checked by the verifier's
    // face key, a key the page trusts.
    await open('localhost', stranger.page)
    await stranger.page.fill('#verified-folder', folder)
    const read = await runStep(stranger.page, 'verified-read')
    assert.equal(lineOf(read, 'reads folder '), `${folder} at ${HOST}, with no passkey, as anyone's app would`)
    assert.equal(lineOf(read, 'its profile entry states the label: '), 'test/verified')
    assert.match(lineOf(read, "by verifier.forest.foundation's face key: ")!, new RegExp(`^checks, profile id \\S+ \\(proof/verification/${s.offer.face.key}\\)$`))
    assert.ok(!read.some((l) => l.startsWith('by a key this page does not trust')), read.join('\n'))

    // The mark found set: the next run proves on one thread, and the mark stays.
    await page.fill('#verified-label', 'test/verified-2')
    await s.hosts.gift(lineOf(await runStep(page, 'verified-start', true), 'folder id: ')!)
    await runStep(page, 'verified-start')
    await page.evaluate(() => localStorage.setItem('forest-test/proving', 'set'))
    workers.length = 0
    const marked = await runStep(page, 'verified-make')
    assert.equal(lineOf(marked, 'proves on '), '1 thread: a run on several threads did not finish on this device, or made no proof in its time')
    assert.equal(lineOf(marked, 'made and kept: '), `${s.offer.face.key.slice(0, 8)}…`)
    assert.equal(workers.filter((u) => u.startsWith('blob:')).length, 0, 'no thread of snarkjs’s')
    assert.equal(await markOn(page), 'set')
  } finally {
    await stranger.context.close()
    await d.context.close()
    await s.stop()
  }
})

test('People, two people each on a device of their own: each starts People; one asks the other by their People folder id, which writes no connection; the other sees the ask, its words with no mark, and answers; each writes theirs, naming the other by profile id, as each People folder shows its face proof from its start; one removes theirs, and the other is told nothing', async () => {
  const s = await services()
  const ada = await withPasskey('app.forest.foundation')
  const bea = await withPasskey('app.forest.foundation')
  try {
    // Each: the first run through, its face signature kept in the Profiles folder; the stock bought; People started from it.
    const started: string[] = []
    for (const [d, person] of [[ada, 'ada'], [bea, 'bea']] as const) {
      await readAndTick(d.page)
      const sessionId = await openCheck(d.page)
      s.verifier.face(sessionId, person)
      await open('app.forest.foundation', d.page, `/test?verificationSessionId=${sessionId}&status=Approved`)
      for (const step of ['run-finish', 'run-redeem', 'run-start', 'run-keep']) await runStep(d.page, step)
      await runStep(d.page, 'credits-stock')
      const start = await runStep(d.page, 'people-start')
      assert.notEqual(lineOf(start, 'funded with: '), 'nothing', 'its host asked: funded from the stock')
      assert.equal(lineOf(start, 'verification proofs in its start: '), '1', 'its proof from the face signature, made in the worker, in its start')
      started.push(lineOf(start, 'your People folder id: ')!)
      const again = await runStep(d.page, 'people-start')
      assert.equal(lineOf(again, 'funded with: '), 'nothing', 'started before: given back')
      assert.equal(lineOf(again, 'verification proofs in its start: '), '1', 'the proof it holds already')
    }
    const [adaFolder, beaFolder] = started as [string, string]

    // Ada asks Bea, with words: a face signature holds no name, so the ask carries none, and no proof is made.
    const workers: string[] = []
    ada.page.on('worker', (worker) => void workers.push(worker.url()))
    await ada.page.fill('#people-folder', beaFolder)
    await ada.page.fill('#people-text', 'Hello Bea, it is Ada')
    const asked = await runStep(ada.page, 'people-ask')
    assert.match(lineOf(asked, 'asked: ')!, /^message \d+, in a new conversation$/)
    assert.equal(lineOf(asked, 'your name shown: '), 'none: no signature kept in your Profiles folder holds a name')
    assert.deepEqual(workers, [], 'no proof made')
    // A write is an entry sent; the host's reads are signed POSTs too (/v1/folder, /v1/conversation, /v1/knocks/list).
    const entriesSent = () => sent.filter((r) => r === `POST ${HOST}/v1/entries`).length
    let writes = entriesSent()
    const early = await runStep(ada.page, 'people-write')
    assert.deepEqual([lineOf(early, 'where you stood: '), early.includes('not written: it is written once both have asked')], ['I asked', true], early.join('\n'))
    assert.equal(entriesSent(), writes, 'one side asking writes nothing')

    // Bea sees it: Ada's words, with no mark.
    const seen = await runStep(bea.page, 'people-asks')
    assert.equal(lineOf(seen, `${adaFolder}: `), 'they asked')
    assert.equal(lineOf(seen, '  their words: '), 'Hello Bea, it is Ada')
    assert.equal(lineOf(seen, '  their name: '), 'none that holds: their words stand with no mark')
    assert.equal(lineOf(seen, '  they hold one about you: '), 'no')

    // Bea answers, in the same conversation, and writes hers: Ada's folder shows the verification proof its start carried, by a key this page trusts, so it names her by her profile id.
    await bea.page.fill('#people-folder', adaFolder)
    assert.match(lineOf(await runStep(bea.page, 'people-ask'), 'asked: ')!, /^message \d+, in the conversation read$/)
    const beaWrote = await runStep(bea.page, 'people-write')
    assert.deepEqual(
      ['where you stood: ', 'written at: '].map((l) => lineOf(beaWrote, l)),
      ['both asked', connectionPath(adaFolder)],
      beaWrote.join('\n'),
    )
    assert.match(lineOf(beaWrote, 'naming them by: ')!, /^profile id [1-9A-HJ-NP-Za-km-z]{32,44}$/)
    writes = entriesSent()
    const again = await runStep(bea.page, 'people-write')
    assert.deepEqual([lineOf(again, 'where you stood: '), lineOf(again, 'written at: '), lineOf(again, 'funded with: ')], ['connected', `${connectionPath(adaFolder)}, as every host held it already`, 'nothing'])
    assert.equal(entriesSent(), writes, 'written once')

    // Ada writes hers: each holds one about the other.
    assert.equal(lineOf(await runStep(ada.page, 'people-write'), 'written at: '), connectionPath(beaFolder))
    const adaSees = await runStep(ada.page, 'people-asks')
    assert.deepEqual([lineOf(adaSees, `${beaFolder}: `), lineOf(adaSees, '  they hold one about you: ')], ['connected', 'yes'])
    assert.match(lineOf(adaSees, '  yours names them by ')!, /^profile id [1-9A-HJ-NP-Za-km-z]{32,44}$/)
    assert.equal(lineOf(await runStep(bea.page, 'people-asks'), '  they hold one about you: '), 'yes')

    // Ada removes hers: a delete at its path. Bea is told nothing: hers stays, and Ada no longer holds one.
    const removed = await runStep(ada.page, 'people-remove')
    assert.deepEqual([lineOf(removed, 'removed: '), removed.includes('they are told nothing')], [connectionPath(beaFolder), true])
    writes = entriesSent()
    assert.equal(lineOf(await runStep(ada.page, 'people-remove'), 'removed: '), `${connectionPath(beaFolder)}, which was not there: nothing sent`)
    assert.equal(entriesSent(), writes, 'nothing sent to remove what is not there')
    const adaAfter = await runStep(ada.page, 'people-asks')
    assert.equal(lineOf(adaAfter, `${beaFolder}: `), 'removed')
    assert.match(lineOf(adaAfter, '  removed by you at ')!, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/)
    const beaAfter = await runStep(bea.page, 'people-asks')
    assert.deepEqual([lineOf(beaAfter, `${adaFolder}: `), lineOf(beaAfter, '  they hold one about you: ')], ['connected', 'no'])
    const notBack = await runStep(ada.page, 'people-write')
    assert.deepEqual([lineOf(notBack, 'where you stood: '), notBack.includes('not written: it is written once both have asked')], ['removed', true], 'her old ask brings nothing back')
  } finally {
    await ada.context.close()
    await bea.context.close()
    await s.stop()
  }
})

test('morning emails in the app’s screens: turned on, the passkey asked and the index then, waiting for the link, on once it is pressed and back on the page, and on a fresh page from what the device remembers; nothing of them in the browser’s storage but whether they are on; turned off, and the service holds the secret no more', async () => {
  const notify = await startNotify()
  const s = await services(undefined, notify.pushes)
  standIns.set(NOTIFY, notify.url)
  const d = await withPasskey('app.forest.foundation')
  const email = 'ada.morning@example.com'
  // What the page sent the notify service as its secret: the bearer token of its reads.
  const secrets = new Set<string>()
  d.page.on('request', (r) => {
    const auth = r.headers().authorization
    if (r.url().startsWith(`${NOTIFY}/`) && auth?.startsWith('Bearer ')) secrets.add(auth.slice('Bearer '.length))
  })
  try {
    await firstRunThrough(d.page, s.verifier, 'ada')
    // The app's screens, with this passkey in use and setup done, as the device remembers them once through.
    await d.page.evaluate(() => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: ['face'], profiles: [], setup: 'done' }))
    })
    await d.page.goto(at('app.forest.foundation', '/you'))
    await d.page.getByRole('button', { name: /^Email/ }).click()
    await d.page.waitForURL(at('app.forest.foundation', '/you/email'))
    // Off, with nothing held: Turn on asks the passkey, and the seed held, the app asks the index what it signed, for this verified person's proofs on its lists.
    await d.page.fill('#emails-email', email)
    const asked = d.page.waitForRequest(`${INDEX}/`)
    await d.page.getByRole('button', { name: 'Turn on' }).click()
    await asked
    await d.page.getByText('Check your email to confirm.').waitFor()
    assert.equal(await notify.press(email), 200)
    // Back on the page after pressing the link: read again.
    await d.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await d.page.locator('#emails-state', { hasText: /^On$/ }).waitFor()
    await d.page.getByText(email).waitFor()

    // A fresh page: nothing held, You and Email draw what the device remembers, and never the email.
    await d.page.goto(at('app.forest.foundation', '/you'))
    await d.page.getByRole('button', { name: 'Email Every morning' }).waitFor()
    await d.page.goto(at('app.forest.foundation', '/you/email'))
    await d.page.locator('#emails-state', { hasText: /^On$/ }).waitFor()
    const stored = await storedOn(d.page)
    for (const [what, value] of [['the email', email], ['the service', NOTIFY]]) assert.ok(!stored.includes(value!), `${what} is kept on the device`)

    // Turn off asks the passkey, and reads the secret from the Profiles folder again.
    await d.page.getByRole('button', { name: 'Turn off' }).click()
    await d.page.getByRole('button', { name: 'Turn on' }).waitFor()
    assert.equal(secrets.size, 1, 'one secret, read from the Profiles folder each time')
    const [secret] = [...secrets] as [string]
    assert.ok(!(await storedOn(d.page)).includes(secret), 'its secret is kept on the device')
    assert.equal(await readEmail(notify.url, secret), null, 'the service holds that secret no more')
    assert.ok(!(await storedOn(d.page)).includes(email))
    // What the app does by itself once the seed is held finishes before the device goes: a route cut off mid-answer would throw.
    await d.page.waitForLoadState('networkidle')
  } finally {
    standIns.delete(NOTIFY)
    await d.context.close()
    await s.stop()
    await notify.stop()
  }
})

test('Your AI and Connect your AI: the passkey asked as Your AI opens, the ways as rows with none connected, Add to Claude opening Claude’s own link with Forest filled in, in a new tab, and two lines here on what to press there, Add to ChatGPT its steps, Another AI the address and one line, no Claude Code; in setup its own look, centred, the examples big, with only the back arrow to Start and Skip going home, and Claude connected in another tab noticed by itself, with Next; Write to us copied; Passkeys: Add’s first press reading, Show and Hide the 24 words, a backup added, its folder funded from the stock, its day shown, and removed by two presses', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  // WebKit names no clipboard permission: there what was copied is not read back.
  if (ENGINE === 'chromium') await d.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: at('app.forest.foundation', '') })
  const copied = () => (ENGINE === 'chromium' ? page.evaluate(() => navigator.clipboard.readText()) : null)
  // Claude's page, answered here: the address it was opened at is what counts, and nothing leaves this machine.
  await d.context.route('https://claude.ai/**', (route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: "<p>Claude's page.</p>" }))
  const remember = (setup: string) =>
    page.evaluate((setup) => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: ['face'], profiles: [], setup }))
    }, setup)
  try {
    await firstRunThrough(page, s.verifier, 'ada')
    await remember('done')

    // Your AI, from You, never read on this device and the seed not held: the passkey asked as it opens, with no press.
    await page.goto(at('app.forest.foundation', '/you'))
    const asked = d.asked
    await page.getByRole('button', { name: /^Your AI/ }).click()
    await page.waitForURL(at('app.forest.foundation', '/you/ai'))
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), 'Your AI')
    // Read: none connected, so nothing is listed, and no quiet link is left to press.
    await page.waitForFunction(() => Array.isArray((JSON.parse(localStorage.getItem('forest/app')!) as { ai: unknown }).ai))
    assert.equal(await page.getByRole('button', { name: 'Show my AI apps' }).count(), 0)
    assert.equal(d.asked, asked + 1, 'the passkey asked once')
    assert.equal(await page.locator('main.your-ai .rows:not(.ways)').count(), 0, 'no AI app listed')
    assert.equal(await page.getByText('Ask your AI to').count(), 0, 'the examples are setup’s alone')
    // None connected: the ways as rows at once, not setup's big buttons, and no Connect another AI to press first.
    assert.deepEqual(await page.locator('main.your-ai .ways .row').allInnerTexts(), ['Add to Claude', 'Add to ChatGPT', 'Another AI'])
    assert.equal(await page.locator('main.your-ai .two-up').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Connect another AI' }).count(), 0)
    const claudeNext = ['In Claude, press Add.', "Then press Connect: you'll come back here to pick your profiles."]
    const inClaude = page.getByRole('list', { name: 'In Claude' })
    assert.equal(await inClaude.count(), 0, 'the two lines wait for the press')

    // Add to Claude: Claude's own link, Forest's name and the connector's address filled in, in a new tab; this one left as it is.
    const claude = 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Forest&connectorUrl=https%3A%2F%2Fmcp.forest.foundation'
    const link = page.getByRole('link', { name: 'Add to Claude' })
    assert.equal(await link.getAttribute('href'), claude)
    const opened = d.context.waitForEvent('page')
    await link.click()
    const tab = await opened
    await tab.waitForLoadState()
    assert.equal(tab.url(), claude)
    await tab.close()
    assert.equal(page.url(), at('app.forest.foundation', '/you/ai'))
    // This tab says what to press in Claude, in two numbered lines.
    assert.deepEqual((await inClaude.locator('li').allInnerTexts()).map((t) => t.replace(/^\d\s*/, '').trim()), claudeNext)

    // Add to ChatGPT: its three steps and the address to copy; the back arrow goes back to Your AI.
    await page.getByRole('link', { name: 'Add to ChatGPT' }).click()
    await page.waitForURL(at('app.forest.foundation', '/you/ai/chatgpt'))
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), 'Add to ChatGPT')
    await page.getByText('mcp.forest.foundation', { exact: true }).waitFor()
    assert.equal(await page.locator('.connect-steps > li').count(), 3)
    assert.equal(await page.getByRole('link', { name: 'Plugins' }).getAttribute('href'), 'https://chatgpt.com/plugins')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/you/ai'))
    // Another AI: the address, copied, and one line; no Claude Code and no other app named.
    await page.getByRole('link', { name: 'Another AI' }).click()
    await page.waitForURL(at('app.forest.foundation', '/you/ai/other'))
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), 'Another AI')
    await page.getByText('mcp.forest.foundation', { exact: true }).waitFor()
    assert.equal(await page.locator('.connect-steps').count(), 0, 'no steps')
    assert.equal(await page.getByRole('main').getByRole('heading', { level: 2 }).count(), 0, 'no Claude Code')
    assert.equal(await page.getByText(/Claude Code|claude mcp/).count(), 0)
    await page.getByText("This is Forest's address for AI apps. In your AI's settings, add a new connector with it.", { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Copy the address' }).click()
    await page.getByRole('button', { name: 'Copied' }).waitFor()
    if (ENGINE === 'chromium') assert.equal(await copied(), 'https://mcp.forest.foundation')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/you/ai'))

    // Write to us, in About Forest: the address shown, copied by a press, and no mail app opened.
    await page.goto(at('app.forest.foundation', '/you/about'))
    const write = page.getByRole('button', { name: /^Write to us/ })
    await write.getByText('support@forest.foundation', { exact: true }).waitFor()
    await write.click()
    await write.getByText('Copied', { exact: true }).waitFor()
    if (ENGINE === 'chromium') assert.equal(await copied(), 'support@forest.foundation')
    assert.equal(await page.locator('a[href^="mailto:"]').count(), 0, 'no mail link')

    // In setup, Connect your AI, its own look: centred, "Ask your AI to" and the example big, only the back arrow to Start (tested with Start), and Skip goes home, setup done.
    await remember('ai')
    await page.goto(at('app.forest.foundation', '/start/ai'))
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), 'Connect your AI')
    await page.getByText('Ask your AI to').waitFor()
    assert.ok(Number.parseFloat(await page.locator('.asks > strong').evaluate((e) => getComputedStyle(e).fontSize)) >= 30, 'the example big')
    assert.equal(await page.locator('main.connect-ai .connect-group').count(), 1, 'one centred group')
    assert.equal(await page.getByRole('button', { name: 'Back', exact: true }).count(), 0)
    assert.equal(await page.getByRole('link', { name: 'Add to Claude' }).getAttribute('href'), claude)
    await page.getByRole('link', { name: 'Add to ChatGPT' }).click()
    await page.waitForURL(at('app.forest.foundation', '/start/ai/chatgpt'))
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/start/ai'))
    await page.getByRole('button', { name: 'Skip' }).click()
    await page.waitForURL(at('app.forest.foundation', '/'))
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('forest/app')!).setup), 'done')

    // In setup again: Add to Claude says the two lines here too; then Claude connects, which the
    // sign-in screen remembers in its own tab, and this screen says so by itself, with Next.
    await remember('ai')
    await page.goto(at('app.forest.foundation', '/start/ai'))
    const setupTab = d.context.waitForEvent('page')
    await page.getByRole('link', { name: 'Add to Claude' }).click()
    await (await setupTab).close()
    assert.deepEqual((await inClaude.locator('li').allInnerTexts()).map((t) => t.replace(/^\d\s*/, '').trim()), claudeNext)
    assert.equal(await page.getByRole('button', { name: 'Next' }).count(), 0, 'no Next before an AI app connects')
    const signIn = await d.context.newPage()
    await signIn.goto(at('app.forest.foundation', '/test'))
    await signIn.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('forest/app')!) as Record<string, unknown>
      localStorage.setItem('forest/app', JSON.stringify({ ...kept, setup: 'done', ai: [{ id: 'c'.repeat(32), name: 'Claude', profiles: 1, ending: false }] }))
    })
    await signIn.close()
    await page.getByText('Claude is connected', { exact: true }).waitFor()
    assert.equal(await page.locator('main.connect-ai .done-mark').count(), 1, 'with a check')
    assert.equal(await page.getByRole('button', { name: 'Skip' }).count(), 0, 'Skip gone')
    assert.equal(await page.getByRole('link', { name: 'Add to Claude' }).count(), 0, 'the ways gone')
    assert.equal(await page.locator('main.connect-ai .connect-group button.btn').count(), 1, 'Next the one main button')
    await page.getByRole('button', { name: 'Next' }).click()
    await page.waitForURL(at('app.forest.foundation', '/'))
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('forest/app')!).setup), 'done')

    // Passkeys, the seed not held: the row offers Add, with no detail; its first press asks the passkey and shows None, making nothing.
    await page.goto(at('app.forest.foundation', '/you/passkeys'))
    const backupRow = page.locator('.passkeys > li').first()
    await backupRow.getByText('Backup passkey').waitFor()
    assert.equal(await backupRow.getByText('None').count(), 0)
    const made = d.made
    await backupRow.getByRole('button', { name: 'Add', exact: true }).click()
    await backupRow.getByText('None', { exact: true }).waitFor()
    assert.equal(d.made, made, 'no passkey made by the first press')

    // The 24 words: Show, the words and the one line; Hide.
    await page.getByRole('button', { name: 'Show', exact: true }).click()
    await page.getByText('Anyone with these words can open your Forest.').waitFor()
    assert.equal(await page.locator('.words > li').count(), 24)
    await page.getByRole('button', { name: 'Hide' }).click()
    assert.equal(await page.locator('.words').count(), 0)

    // Add: a backup passkey made in the press, its folder funded from the stock where the host asks, its day shown, with Add
    // another; Remove, pressed twice, takes it off.
    await backupRow.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByText(/^Added \d{1,2} [A-Z][a-z]{2}$/).waitFor()
    assert.equal(d.made, made + 1, 'one backup passkey made')
    await page.getByRole('button', { name: 'Add another' }).waitFor()
    await page.getByRole('button', { name: 'Remove' }).click()
    await page.getByRole('button', { name: 'Tap to remove' }).click()
    await backupRow.getByText('None', { exact: true }).waitFor()
    // What the app does by itself once the seed is held finishes before the device goes: a route cut off mid-answer would throw.
    await page.waitForLoadState('networkidle')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('the app’s screens through a face check and an ID check, each in a frame of the app’s page once its tick is ticked, the ID check paid in one too; reloaded at the root mid-check, the root takes the person to Get verified, which asks the passkey by itself and waits for the check, Checking your result meanwhile; out of setup, the face deleted at once from Your checks, after the app’s line and the verifier’s own text, with no undo, then taken off the folders, every folder closed and their list taken out, the passkey signalled gone and this device forgotten, Start saying so once; the same passkey, where it stays, in with no old profile, and dropped, Start finding none; what the checks keep locked on the device, and once kept nothing of it but what its gift came to', async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  // What the app's origin keeps.
  const stored = async () => (await d.context.storageState()).origins.find((o) => o.origin === at('app.forest.foundation', ''))?.localStorage ?? []
  const frameOf = (title: string) => page.locator(`iframe[title="${title}"]`)
  const sessionIn = async (title: string) => new URL((await frameOf(title).getAttribute('src'))!).pathname.split('/').at(-1)!
  try {
    await pagesAtDidit(page, s.verifier, '/face/session')
    await pagesAtDidit(page, s.verifier, '/id/session')
    // The app's screens, with this passkey in use, at setup's first step.
    await page.evaluate(() => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: [], stands: { face: false, id: 'none' }, profiles: null, setup: 'verify' }))
    })
    // A fresh page holds no seed: Get verified as the device remembers it, no check kept, with its line, and no passkey asked.
    const askedBefore = d.asked
    await page.goto(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Get verified' }).waitFor()
    await page.getByText("So people know you're real.", { exact: true }).waitFor()
    // No check, no app: the back arrow to Start is the only way out, nothing skips it.
    assert.equal(await page.getByRole('button', { name: 'Skip' }).count(), 0, 'no Skip on Get verified')
    await page.getByRole('button', { name: 'Take a selfie' }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify/face'))
    await drawsWordForWord(page, 'What the face check does', s.offer.face.consent)
    const testNetwork = page.getByText(TEST_NETWORK, { exact: true })
    assert.equal(await testNetwork.count(), 1, 'the test network said before the face check')
    assert.ok((await testNetwork.boundingBox())!.y < (await page.getByRole('region', { name: 'What the face check does' }).boundingBox())!.y, 'above the verifier’s text')
    const start = page.getByRole('button', { name: 'Start', exact: true })
    assert.ok(!(await page.getByRole('checkbox', { name: s.offer.agree }).isChecked()), 'the tick empty by default')
    assert.ok(await start.isDisabled(), 'nothing starts before the tick')
    await page.getByRole('checkbox', { name: s.offer.agree }).check()
    assert.equal(d.asked, askedBefore, 'no passkey asked before a press that needs it')
    await start.click()

    // The face check in a frame of the app's page.
    await page.frameLocator('iframe[title="Your face check"]').locator('#through').waitFor()
    assert.equal(await frameOf('Your face check').getAttribute('allow'), 'camera; microphone; fullscreen; autoplay; encrypted-media')
    assert.equal(page.url(), at('app.forest.foundation', '/verify/face'), 'the person never left the app')
    const faceSession = await sessionIn('Your face check')
    const kept = (await stored()).filter((e) => e.name.startsWith('forest/checks/'))
    assert.equal(kept.length, 1)
    assert.match(kept[0]!.value, /^[\w-]+$/, 'kept locked')
    assert.ok(!JSON.stringify(await stored()).includes(faceSession), 'the check’s session is kept in the clear')

    // Reloaded at the root mid-check, as back from the check's own page, the check passed at Didit: Get verified, the
    // face card saying "Checking your result…" alone while the passkey is asked once by itself and the answer waited
    // for, then Verified with no press.
    s.verifier.face(faceSession, 'ada')
    const askedOnReturn = d.asked
    await page.goto(at('app.forest.foundation', '/'))
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('region', { name: 'Face', exact: true }).getByText('Checking your result…', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Continue your check' }).count(), 0, 'nothing to press while it waits')
    await page.getByText('Verified', { exact: true }).waitFor()
    assert.equal(d.asked, askedOnReturn + 1, 'the passkey asked once, by itself')
    // A check kept: Your checks, with no line under it, and no backup offered in setup.
    await page.getByRole('heading', { name: 'Your checks' }).waitFor()
    assert.equal(await page.getByText("So people know you're real.", { exact: true }).count(), 0, 'no line once a check is kept')
    assert.equal(await page.getByRole('button', { name: 'Delete your face' }).count(), 0, 'never in setup')
    assert.equal(await page.getByText(/backup/i).count(), 0, 'the backup waits in Passkeys')
    // Once kept, only what its gift came to stays, locked: opened below, with the seed.
    const afterFace = (await stored()).filter((e) => e.name.startsWith('forest/checks/'))
    assert.equal(afterFace.length, 1)

    // The ID check: the tick and the right to cancel, paid in a frame, the check taken in another.
    await page.getByRole('button', { name: 'Verify with your ID' }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify/id'))
    await page.selectOption('select', 'GBR')
    await drawsWordForWord(page, 'What the ID check does', s.offer.consent)
    assert.equal(await page.getByText(s.offer.id.cancelRight, { exact: true }).count(), 1, 'the right to cancel, above Pay')
    const pay = page.getByRole('button', { name: /^Pay/ })
    assert.ok(await pay.isDisabled(), 'nothing is paid before the tick')
    await page.getByRole('checkbox', { name: s.offer.agree }).check()
    await pay.click()
    await page.frameLocator('iframe[title="Pay for the ID check"]').locator('#pay').waitFor()
    const [address, secret] = (await frameOf('Pay for the ID check').getAttribute('src'))!.split('#')
    assert.equal(address, `${VERIFIER}/id/pay`, "the verifier's own page")
    const checkout = secret!.split('_secret_')[0]!
    s.verifier.pay(checkout)
    await page.frameLocator('iframe[title="Pay for the ID check"]').locator('#pay').click()
    const idCheck = page.frameLocator('iframe[title="Your ID check"]')
    await idCheck.locator('#through').waitFor()
    s.verifier.id(await sessionIn('Your ID check'), 'ada')
    await idCheck.locator('#through').click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('region', { name: 'Face + ID' }).getByText('Verified', { exact: true }).waitFor()
    assert.equal(await page.getByText('Verified', { exact: true }).count(), 2, 'face, and face and ID')
    assert.equal(s.verifier.hold(checkout), 'taken')
    const remembered = await page.evaluate(() => JSON.parse(localStorage.getItem('forest/app')!) as { checks: string[]; stands: unknown })
    assert.deepEqual([remembered.checks, remembered.stands], [['face', 'id'], { face: false, id: 'none' }])
    const afterId = (await stored()).filter((e) => e.name.startsWith('forest/checks/'))

    // Setup goes on: Continue to the first profiles.
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.waitForURL(at('app.forest.foundation', '/start/profiles'))
    await page.getByRole('heading', { name: 'Your first profiles' }).waitFor()

    // People and a market profile started and listed, from Node with the seed the passkey gives, as the screens start them.
    const reach = { fetch: ((input: string | URL | Request, init?: RequestInit) => fetch(String(input).replace(HOST, s.hosts.urls[0]!), init)) as typeof fetch }
    await page.goto(at('app.forest.foundation', '/harness/harness.html'))
    await page.waitForFunction(() => document.title === 'ready')
    const seed = b64u.decode(await page.evaluate(() => (globalThis as unknown as { person: Person }).person.seed()))
    const passkeyId = await page.evaluate(() => (JSON.parse(localStorage.getItem('forest-test/passkeys')!) as { id: string }[])[0]!.id)
    const folders: string[] = []
    for (const label of ['tutoring/tutor', 'people']) {
      const main = await mainKey(seed, label)
      folders.push(folderIdOf(main.publicKey))
      await s.hosts.gift(folderIdOf(main.publicKey), 10, [HOST])
      await startFolder(main, label, { hosts: [HOST] }, reach)
    }
    await writeStarted(seed, ['tutoring/tutor', 'people'].map((label) => ({ label, hosts: [HOST] })), [HOST], reach)

    // Out of setup, the Face card ends with Delete your face: its sheet shows the app's one line that
    // this closes the Forest, then the verifier's own text word for word, asking nothing; Delete my
    // face asks the passkey and deletes it at once, nothing anywhere offering to undo it. A face
    // deleted ends this Forest: the app takes it off the folders, closes every folder started and
    // takes their list out, tells the browser this passkey is gone, forgets this device, and Start
    // shows one line, that the face is deleted.
    await page.evaluate(() => localStorage.setItem('forest/app', JSON.stringify({ ...JSON.parse(localStorage.getItem('forest/app')!), setup: 'done' })))
    await page.goto(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Your checks' }).waitFor()
    const faceCard = page.getByRole('region', { name: 'Face', exact: true })
    const deleting = page.getByRole('dialog', { name: 'Delete your face?' })
    const askedThen = d.asked
    await faceCard.getByRole('button', { name: 'Delete your face' }).click()
    await deleting.waitFor()
    await drawsWordForWord(page, 'What deleting your face means', s.offer.face.deletion)
    const closes = deleting.getByText('This closes your Forest: your profiles are closed and this passkey is forgotten. You can start again.', { exact: true })
    assert.ok((await closes.boundingBox())!.y < (await page.getByRole('region', { name: 'What deleting your face means' }).boundingBox())!.y, 'the app’s line above the verifier’s text')
    assert.equal(d.asked, askedThen, 'the sheet asks nothing')
    // What the app tells the browser, recorded: the real call drops the passkey, which is made below with the same words.
    await page.evaluate(() => {
      const w = globalThis as unknown as { signalled: unknown[] }
      w.signalled = []
      Object.assign(PublicKeyCredential, { signalUnknownCredential: async (o: unknown) => void w.signalled.push(o) })
    })
    await deleting.getByRole('button', { name: 'Delete my face' }).click()
    await page.locator('main.start-screen').getByText('Your face is deleted.', { exact: true }).waitFor()
    assert.equal(await page.getByText(/undo/i).count(), 0, 'no undo anywhere')
    assert.equal(d.asked, askedThen + 1, 'the passkey asked on the press')
    assert.equal(sent.filter((r) => r === `POST ${VERIFIER}/delete`).length, 1)
    assert.equal(await page.evaluate(() => localStorage.getItem('forest/app')), null, 'this device forgotten')
    assert.deepEqual(await page.locator('main.start-screen button').allTextContents(), ['Start', 'I already use Forest'], 'Start and its link, and nothing else')
    const facesLeft = (await stored()).filter((e) => e.name.startsWith('forest/checks/'))
    // The browser told this passkey is gone, by its id and the app's relying party, and this device names it no more.
    const signalled = await page.evaluate(() => (globalThis as unknown as { signalled: unknown[] }).signalled)
    assert.deepEqual(signalled, [{ rpId: 'app.forest.foundation', credentialId: passkeyId }])
    assert.equal(await page.evaluate(() => localStorage.getItem('forest-test/passkeys')), '[]')
    // Every folder started is closed, never deleted, and the list of them is out of the Profiles folder.
    assert.deepEqual((await readStarted(seed, [HOST], reach)).folders, [])
    for (const folder of folders) assert.ok(isClosed((await readFolderAt(folder, [HOST], reach, [])).profile!.fields.body), folder)
    // A reload: Start, with no line.
    await page.reload()
    await page.locator('main.start-screen').waitFor()
    assert.equal(await page.getByText('Your face is deleted.').count(), 0, 'said once')

    // The same passkey, where the browser could not drop it: in, as a new Forest would be, with the ID check it still holds,
    // at Your first profiles with none started.
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/start/profiles'))
    await page.getByRole('heading', { name: 'Your first profiles' }).waitFor()
    assert.equal(await page.getByLabel('Started').count(), 0, 'no old profile')
    assert.deepEqual(await page.evaluate(() => (JSON.parse(localStorage.getItem('forest/app')!) as { profiles: unknown }).profiles), [])
    // The browser's own call, with what the app sent: the passkey goes from the password manager, and Start finds none, so
    // its press makes a new Forest.
    await page.evaluate((o) => (PublicKeyCredential as unknown as { signalUnknownCredential: (o: unknown) => Promise<void> }).signalUnknownCredential(o), signalled[0])
    assert.equal((await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.authenticator })).credentials.length, 0, 'dropped')
    await page.getByRole('button', { name: 'Back to Start' }).click()
    const madeBefore = d.made
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Get verified' }).waitFor()
    assert.equal(d.made, madeBefore + 1, 'none found, a new Forest made')
    await page.waitForLoadState('networkidle')

    // What stays after each check opens to what its gift came to, and nothing else: no session, payment or signature.
    for (const [left, check] of [[afterFace, 'face'], [afterId, 'id']] as const) {
      assert.equal(left.length, 1)
      const opened = (await openOnDevice(seed, 'forest-app/checks', left[0]!.value, 'the checks')) as { gift?: { check: string; came: string; millionths: number } }
      assert.deepEqual(Object.keys(opened), ['gift'], `${check}: ${JSON.stringify(opened)}`)
      assert.deepEqual([opened.gift!.check, opened.gift!.came], [check, 'added'])
      assert.ok(opened.gift!.millionths > 0)
    }
    // Once the face is deleted, the device keeps nothing of the face check: what the ID check's gift came to alone.
    const leftNow = facesLeft.length ? ((await openOnDevice(seed, 'forest-app/checks', facesLeft[0]!.value, 'the checks')) as { gift?: { check: string }; face?: unknown }) : {}
    assert.ok(!('face' in leftNow) && leftNow.gift?.check !== 'face', JSON.stringify(leftNow))
    // The Profiles folder keeps the ID check's signature and no face signature, and the verifier's face signature is not kept again.
    const keys = (await keptSignatures(seed, [HOST], reach)).map((k) => k.signature.key)
    assert.ok(keys.length > 0 && !keys.includes(s.offer.face.key), JSON.stringify(keys))
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('the app’s screens while the verifier’s ID check is not for sale: setup showing Face + ID dimmed and not live yet; a face check refused as a similar face, and one as too young, each sheet saying the ID check opens at the real launch, with no button for it, its other buttons staying; for sale, the button back and the line gone', async () => {
  const s = await services()
  const devices: Device[] = []
  try {
    /** A person's one free face check, on a device of their own, as Didit says it came out, the ID check for sale or not: the sheet it ends in. */
    const faceCheck = async (how: { risks?: string[]; age?: number }, title: string, forSale = false) => {
      const d = await withPasskey('app.forest.foundation')
      devices.push(d)
      const { page } = d
      await pagesAtDidit(page, s.verifier, '/face/session')
      // What the verifier offers, as in the test network: the ID check not for sale, no price.
      if (!forSale)
        await page.route(`${VERIFIER}/`, async (route) => {
          const response = await route.fetch({ url: `${s.verifier.address}/` })
          const offer = (await response.json()) as { id: { forSale: boolean; price: unknown } }
          await route.fulfill({ response, json: { ...offer, id: { ...offer.id, forSale: false, price: null } } })
        })
      await page.evaluate(() => {
        const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
        localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: [], stands: { face: false, id: 'none' }, profiles: null, setup: 'verify' }))
      })
      await page.goto(at('app.forest.foundation', '/verify'))
      // Face + ID in setup: for sale, its card with its button; not for sale, dimmed, Not live yet, nothing to press, as Your
      // checks shows it (28b3).
      await page.getByRole('button', { name: 'Take a selfie' }).waitFor()
      const idCard = page.getByRole('region', { name: 'Face + ID' })
      assert.equal(await idCard.count(), 1, 'Face + ID in setup')
      assert.equal(await idCard.getByRole('button').count(), forSale ? 1 : 0, forSale ? 'its button' : 'nothing to press')
      assert.equal(await idCard.getAttribute('aria-disabled'), forSale ? null : 'true', 'dimmed only while not for sale')
      assert.equal(await idCard.getByText('Not live yet', { exact: true }).count(), forSale ? 0 : 1)
      await page.getByRole('button', { name: 'Take a selfie' }).click()
      await page.waitForURL(at('app.forest.foundation', '/verify/face'))
      await page.getByText(TEST_NETWORK, { exact: true }).waitFor()
      await page.getByRole('checkbox', { name: s.offer.agree }).check()
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      const frame = page.frameLocator('iframe[title="Your face check"]')
      await frame.locator('#through').waitFor()
      s.verifier.face(new URL((await page.locator('iframe[title="Your face check"]').getAttribute('src'))!).pathname.split('/').at(-1)!, 'ada', how)
      await frame.locator('#through').click()
      const sheet = page.getByRole('dialog', { name: title })
      await sheet.waitFor()
      assert.equal(await sheet.getByText('The ID check opens at the real launch.', { exact: true }).count(), forSale ? 0 : 1, `${title}: when the ID check opens`)
      assert.equal(await sheet.getByRole('button', { name: 'Verify with your ID' }).count(), forSale ? 1 : 0, `${title}: the button for the ID check`)
      return { page, sheet }
    }

    const similar = await faceCheck({ risks: ['DUPLICATED_FACE'] }, 'Someone with a similar face is already verified')
    // Each sheet ends with the support address in small print and Copy beside it: no mail link.
    assert.deepEqual(await similar.sheet.getByRole('button').allTextContents(), ['', 'Use my other passkey', 'Copy'], 'the Close handle, the other passkey and Copy, nothing else')
    assert.equal(await similar.sheet.locator('a[href^="mailto:"]').count(), 0, 'no mail link')
    const young = await faceCheck({ age: 15 }, "We couldn't confirm you're 18 or older")
    assert.deepEqual(await young.sheet.getByRole('button').allTextContents(), ['', 'Copy'], 'the Close handle and Copy alone')
    await young.page.keyboard.press('Escape')
    await young.sheet.waitFor({ state: 'detached' })
    // Closed, the card says the same in its quiet line.
    await young.page.getByRole('region', { name: 'Face', exact: true }).getByText("Couldn't confirm you're 18 or older").waitFor()
    // For sale, with nothing in the app changed: the button is back, the line gone.
    const sold = await faceCheck({ age: 15 }, "We couldn't confirm you're 18 or older", true)
    assert.deepEqual(await sold.sheet.getByRole('button').allTextContents(), ['', 'Verify with your ID', 'Copy'])
  } finally {
    for (const d of devices) await d.context.close()
    await s.stop()
  }
})

test('Start: one button and the quiet link I already use Forest; with no Forest passkey in this browser, the link finds none and makes none, its screen with Use a saved passkey and the 24 words; Start makes one from the same press, Get verified; the remembered passkey gone, a press that asks it offers Start again, which shows Start; and Start offers the passkey this browser keeps, makes nothing and goes on where the person stands', async () => {
  const s = await services()
  const d = await newDevice()
  const { page } = d
  const buttons = () => page.locator('main.start-screen button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.textContent))
  try {
    await openRoot(page)
    assert.deepEqual(await buttons(), ['Start', 'I already use Forest'], 'one button and one quiet link')
    // I already use Forest, with none here: the window finds none, nothing is made, and its screen.
    await page.getByRole('button', { name: 'I already use Forest' }).click()
    await page.getByText('Nothing was picked.', { exact: true }).waitFor()
    assert.equal(d.made, 0, 'the link makes nothing')
    assert.deepEqual(await buttons(), ['Back', 'Use a saved passkey', 'Use my 24 words'])
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    assert.deepEqual(await buttons(), ['Start', 'I already use Forest'], 'back at Start')
    // Start, with none here: a new Forest passkey from the same press.
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Get verified' }).waitFor()
    assert.equal(d.made, 1)
    await page.waitForLoadState('networkidle')

    // The passkey this device remembers, deleted from its password manager: the press that asks it gets no answer, and the
    // line under it offers Start again, which forgets this device and shows Start.
    const { credentials } = await d.cdp.send('WebAuthn.getCredentials', { authenticatorId: d.authenticator })
    for (const c of credentials) await d.cdp.send('WebAuthn.removeCredential', { authenticatorId: d.authenticator, credentialId: c.credentialId })
    await page.reload()
    await page.getByRole('button', { name: 'Take a selfie' }).click()
    await page.getByRole('checkbox', { name: s.offer.agree }).check()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByText('Nothing was picked. Try again.', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Start again' }).click()
    await page.locator('main.start-screen').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('forest/app')), null, 'this device forgotten')
    assert.deepEqual(await buttons(), ['Start', 'I already use Forest'])

    // A new one made by Start; this device forgotten by hand; Start offers it from this browser, makes nothing, and setup goes on at Get verified.
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    assert.equal(d.made, 2)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => localStorage.removeItem('forest/app'))
    await openRoot(page)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Get verified' }).waitFor()
    assert.equal(d.made, 2, 'offered and picked, nothing made')
    await page.waitForLoadState('networkidle')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('Start, where the password manager gives the passkey’s secret only to a press of its own (Safari’s): the passkey is made, Start says so and offers Open my passkey, and that press opens exactly it by its id, in, with no second passkey made', async () => {
  const s = await services()
  const d = await newDevice()
  const { page } = d
  // Safari's manager, as far as Start can tell: a new passkey says it gives a PRF secret without giving it, and a get answers
  // only a press that came after the last make or get.
  await d.context.addInitScript(() => {
    let pressed = false
    for (const kind of ['pointerdown', 'click', 'keydown']) addEventListener(kind, () => (pressed = true), true)
    const create = navigator.credentials.create.bind(navigator.credentials)
    const get = navigator.credentials.get.bind(navigator.credentials)
    navigator.credentials.create = async (options) => {
      pressed = false
      const made = (await create(options)) as PublicKeyCredential
      const results = made.getClientExtensionResults.bind(made)
      made.getClientExtensionResults = () => ({ ...results(), prf: { enabled: true } })
      return made
    }
    navigator.credentials.get = async (options) => {
      if (!pressed) throw new DOMException('Not from a press.', 'NotAllowedError')
      pressed = false
      return get(options)
    }
  })
  const buttons = () => page.locator('main.start-screen button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.textContent))
  try {
    await openRoot(page)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByText('Your new passkey is made. Tap Open my passkey to use it.', { exact: true }).waitFor()
    assert.equal(d.made, 1, 'one passkey made')
    assert.equal(d.asked, 0, 'not opened by itself')
    assert.deepEqual(await buttons(), ['Open my passkey', 'I already use Forest'], 'the one button now opens it')
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('forest-test/passkeys') ?? '[]') as { id: string; kind: string }[])
    assert.equal(kept.length, 1, 'its id is kept')
    assert.equal(kept[0]?.kind, 'main')
    // Opening it: asked by its id, from this press, and in.
    await page.getByRole('button', { name: 'Open my passkey' }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Get verified' }).waitFor()
    assert.equal(d.made, 1, 'no second passkey made')
    assert.equal(d.asked, 1, 'asked once, for the one made')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('forest/app') ?? '{}').passkey?.id), kept[0]?.id, 'the passkey in use is the one made')
    await page.waitForLoadState('networkidle')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('setup’s way out, on a phone under the notice: Get verified, Your first profiles and Connect your AI each with a back arrow at the top left, in view, under the strip and covered by nothing, that forgets this device and shows Start, asking once only where a check is not finished; Start looks quietly, naming no passkey: none, it makes one; one, it is picked; the window closed, nothing made, the line says the next press makes a new Forest, I already use Forest opens the browser’s own window and one is picked, and the next press makes one; a manager that keeps one refuses the first make, and the next press makes a new Forest', async () => {
  const s = await services()
  const d = await newDevice(browser, true, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const { page } = d
  await page.route(`${INDEX}/`, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { name: 'index', notice: 'Test network. Everything made here is deleted before the real launch.' } }))
  // Each ask of the browser's passkeys, as the app made it; `closeNext` answers the next one with no passkey after `ms`:
  // a window a person closed, or, at once, a quiet look that shows nothing.
  await page.addInitScript(() => {
    const w = globalThis as unknown as { asks: { named: number; quiet: boolean }[]; closeNext: number | null }
    w.asks = []
    w.closeNext = null
    const get = navigator.credentials.get.bind(navigator.credentials)
    navigator.credentials.get = (options?: CredentialRequestOptions) => {
      w.asks.push({ named: options?.publicKey?.allowCredentials?.length ?? 0, quiet: (options as { uiMode?: string } | undefined)?.uiMode === 'immediate' })
      const ms = w.closeNext
      if (ms === null) return get(options)
      w.closeNext = null
      return new Promise((_, reject) => setTimeout(() => reject(new DOMException('closed', 'NotAllowedError')), ms))
    }
  })
  const asked = () => page.evaluate(() => (globalThis as unknown as { asks: unknown[] }).asks.length)
  const lastAsk = () => page.evaluate(() => (globalThis as unknown as { asks: unknown[] }).asks.at(-1))
  const closeNext = (ms: number) => page.evaluate((ms) => void ((globalThis as unknown as { closeNext: number }).closeNext = ms), ms)
  const startScreen = page.locator('main.start-screen')
  /** The back arrow out of setup: at the top left, under the strip, in view and covered by nothing; pressed, Start, the device forgotten. */
  const backToStart = async () => {
    await page.locator('#root > .strip').waitFor()
    const back = page.getByRole('button', { name: 'Back to Start' })
    await back.waitFor()
    const strip = (await page.locator('#root > .strip').boundingBox())!
    const box = (await back.boundingBox())!
    assert.ok(box.y >= strip.y + strip.height - 0.5, `under the strip: ${JSON.stringify({ strip, box })}`)
    assert.ok(box.x < 40 && box.y < 200 && box.y + box.height <= 844, `top left, in view: ${JSON.stringify(box)}`)
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('button')?.getAttribute('aria-label') ?? null, [box.x + box.width / 2, box.y + box.height / 2]), 'Back to Start', 'nothing covers it')
    await back.click()
    await startScreen.waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('forest/app')), null, 'this device forgotten')
  }
  const inAt = async (path: string, heading: string) => {
    await page.waitForURL(at('app.forest.foundation', path))
    await page.getByRole('heading', { name: heading }).waitFor()
    await page.waitForLoadState('networkidle')
  }
  try {
    // No Forest passkey here: Start looks quietly, naming none, finds none, and makes one from the same press.
    await openRoot(page)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await inAt('/verify', 'Get verified')
    assert.deepEqual(await lastAsk(), { named: 0, quiet: true })
    assert.equal(d.made, 1)

    // Get verified, in setup: back to Start, asking nothing, as no check is under way. Start's quiet look offers the one passkey, picked.
    await backToStart()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await inAt('/verify', 'Get verified')
    assert.deepEqual(await lastAsk(), { named: 0, quiet: true })
    assert.equal(d.made, 1, 'picked, nothing made')

    // The window shown and closed: nothing made, and the line says the next press makes a new Forest. I already use Forest
    // opens the browser's own window, naming none, and the passkey picked gets in.
    const closed = 'Nothing was picked. Tap Start again to make a new Forest.'
    await backToStart()
    await closeNext(1_200)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByText(closed, { exact: true }).waitFor()
    assert.equal(d.made, 1)
    await page.getByRole('button', { name: 'I already use Forest' }).click()
    await inAt('/verify', 'Get verified')
    assert.deepEqual(await lastAsk(), { named: 0, quiet: false })
    assert.equal(d.made, 1, 'picked, nothing made')

    // Closed again, then the next press: a new Forest beside the one kept, asking nothing first.
    await backToStart()
    await closeNext(1_200)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByText(closed, { exact: true }).waitFor()
    const asks = await asked()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await inAt('/verify', 'Get verified')
    assert.equal(d.made, 2)
    assert.equal(await asked(), asks, 'the press after the line makes, looking for nothing first')

    // A quiet look that shows nothing where the manager keeps one this device used: the first make is refused and says so;
    // the next press makes a new Forest.
    await backToStart()
    await closeNext(0)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByText('This password manager already keeps a Forest passkey. Tap Start again to make a new Forest.', { exact: true }).waitFor()
    assert.equal(d.made, 2)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await inAt('/verify', 'Get verified')
    assert.equal(d.made, 3)
    assert.deepEqual((await passkeys(d)).map((p) => p.rpId), ['app.forest.foundation', 'app.forest.foundation', 'app.forest.foundation'], 'three Forest passkeys here')

    // Three Forest passkeys: I already use Forest names none, so the browser offers all three, and one picked gets in.
    await backToStart()
    await page.getByRole('button', { name: 'I already use Forest' }).click()
    await inAt('/verify', 'Get verified')
    assert.deepEqual(await lastAsk(), { named: 0, quiet: false })
    assert.equal(d.made, 3)

    // Your first profiles and Connect your AI: the same arrow, asking nothing.
    for (const [setup, path, heading] of [['profiles', '/start/profiles', 'Your first profiles'], ['ai', '/start/ai', 'Connect your AI']] as const) {
      await page.evaluate((setup) => {
        const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
        localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: ['face'], stands: { face: false, id: 'none' }, profiles: [], setup }))
      }, setup)
      await page.goto(at('app.forest.foundation', path))
      await page.getByRole('heading', { name: heading }).waitFor()
      await backToStart()
    }

    // A face check not finished: one short sheet first, that it stays with this passkey; Go to Start leaves.
    await page.evaluate(() => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: [], stands: { face: true, id: 'none' }, profiles: null, setup: 'verify' }))
    })
    await page.goto(at('app.forest.foundation', '/verify'))
    await page.getByRole('button', { name: 'Back to Start' }).click()
    const leaving = page.getByRole('dialog', { name: 'Go back to Start?' })
    await leaving.getByText('Your check is not finished. It stays with this passkey: pick it on Start to finish it.', { exact: true }).waitFor()
    await leaving.getByRole('button', { name: 'Go to Start' }).click()
    await startScreen.waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('forest/app')), null)
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('the app’s shell: three places, Home, Messages and You, the one shown marked; Appearance on You, at once and before the first paint; Search Forest opening the index in a new tab; a market’s roles in a sheet that holds the focus and closes on Escape, its market’s tile focused again', async () => {
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  try {
    await page.evaluate(() => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: ['face'], stands: { face: false, id: 'none' }, profiles: [], setup: 'done' }))
    })
    await page.goto(at('app.forest.foundation', '/'))
    // Search Forest: one link on the mark's row, Home's top on a phone and the rail's on a laptop, nothing to type,
    // opening the index's front in a new tab, this one left as it is.
    const search = page.getByRole('link', { name: 'Search Forest' })
    assert.deepEqual([await search.getAttribute('href'), await search.getAttribute('target'), await search.getAttribute('rel')], [`${INDEX}/`, '_blank', 'noopener'])
    assert.equal(await page.getByRole('searchbox').count(), 0, 'nothing to type')
    const row = async (l: ReturnType<Page['locator']>) => {
      const b = (await l.boundingBox())!
      return b.y + b.height / 2
    }
    const mark = page.locator('svg.mark:visible')
    assert.equal(await mark.count(), 1, 'one mark')
    assert.ok(Math.abs((await row(mark)) - (await row(search))) < 2, 'the pill on the mark’s row')
    const opened = d.context.waitForEvent('page')
    const searched = d.context.waitForEvent('request', (r) => r.url() === `${INDEX}/`)
    await search.click()
    await searched
    await (await opened).close()
    assert.equal(page.url(), at('app.forest.foundation', '/'))
    // The rail on a laptop, the tabs on a phone: the same three places.
    const places = page.getByRole('navigation', { name: 'Forest' })
    assert.deepEqual((await places.getByRole('link').allTextContents()).filter((t) => t !== 'Search Forest').slice(0, 3), ['Home', 'Messages', 'You'])
    assert.equal(await places.getByRole('link', { name: 'Home' }).getAttribute('aria-current'), 'page')
    await places.getByRole('link', { name: 'You' }).click()
    await page.waitForURL(at('app.forest.foundation', '/you'))
    assert.equal(await places.getByRole('link', { name: 'You' }).getAttribute('aria-current'), 'page')
    assert.equal(await places.getByRole('link', { name: 'Home' }).getAttribute('aria-current'), null)
    // Appearance: Light is Paper at once, kept on the device and set again before the first paint; Auto keeps nothing.
    const mode = () => page.evaluate(() => document.documentElement.dataset.mode ?? null)
    const looks = page.getByRole('group', { name: 'Appearance' })
    assert.equal(await looks.getByRole('button', { name: 'Auto' }).getAttribute('aria-pressed'), 'true')
    await looks.getByRole('button', { name: 'Light' }).click()
    assert.equal(await mode(), 'paper')
    await page.reload({ waitUntil: 'commit' })
    await page.waitForFunction(() => document.body !== null)
    assert.equal(await mode(), 'paper', 'set before the app draws')
    await looks.getByRole('button', { name: 'Dark' }).click()
    assert.equal(await mode(), 'night')
    await looks.getByRole('button', { name: 'Auto' }).click()
    assert.deepEqual([await mode(), await page.evaluate(() => localStorage.getItem('forest-app/appearance'))], [null, null])
    await places.getByRole('link', { name: 'Home' }).click()

    await page.getByRole('main').getByRole('link', { name: /^New/ }).click()
    await page.waitForURL(at('app.forest.foundation', '/new'))
    // Every market the shapes hold.
    assert.deepEqual(await page.locator('.market strong').allTextContents(), ['Goods selling', 'Home repair', 'Language exchange', 'Software development', 'Sports coaching', 'Stays work', 'Tours', 'Tutoring'])
    const tile = page.getByRole('button', { name: 'Sports coaching' })
    await tile.click()
    const sheet = page.getByRole('dialog')
    await sheet.waitFor()
    assert.ok(await page.evaluate(() => document.activeElement?.closest('dialog') !== null), 'the focus in the sheet')
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      assert.ok(await page.evaluate(() => document.activeElement === document.body || document.activeElement?.closest('dialog') !== null), 'the focus never leaves the sheet')
    }
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached' })
    assert.ok(await tile.evaluate((t) => t === document.activeElement), 'back on the tile it opened from')
  } finally {
    await d.context.close()
  }
})

/** A device whose app remembers `kept` for the passkey it made, on top of what a person starts with: nothing held, nothing asked yet. */
async function remembering(kept: Record<string, unknown>) {
  const d = await withPasskey('app.forest.foundation')
  await d.page.evaluate((kept) => {
    const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
    localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: [], stands: { face: false, id: 'none' }, profiles: null, setup: 'verify', ...kept }))
  }, kept)
  return d
}

/** The verifier's GET / as in the test network: the ID check not for sale, no price. */
const notForSale = (page: Page, s: Awaited<ReturnType<typeof services>>) =>
  page.route(`${VERIFIER}/`, async (route) => {
    const response = await route.fetch({ url: `${s.verifier.address}/` })
    const offer = (await response.json()) as { id: { forSale: boolean; price: unknown } }
    await route.fulfill({ response, json: { ...offer, id: { ...offer.id, forSale: false, price: null } } })
  })

/** The setup step the device remembers. */
const setupOf = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('forest/app')!) as { setup: string }).setup)

test('People is no market: Home and Messages’ chips show the market profiles alone, from a list kept with People in it too, the rail none, and nothing of People or connections anywhere', async () => {
  const d = await remembering({ checks: ['face'], profiles: ['people', 'tutoring/tutor'], setup: 'done' })
  const { page } = d
  try {
    await page.goto(at('app.forest.foundation', '/'))
    const main = page.getByRole('main')
    await main.getByRole('link', { name: /Tutoring/ }).waitFor()
    assert.deepEqual(await main.locator('.profiles li').allTextContents(), ['Tutoringtutor'], 'Home: the market profile alone')
    assert.equal(await page.getByText('People', { exact: true }).count(), 0, 'no People anywhere, the rail’s list included')
    assert.equal(await page.getByText('your people').count(), 0)
    // On a laptop the rail lists no profiles: they are Home's alone.
    if (await page.locator('nav.rail').isVisible()) assert.deepEqual(await page.locator('nav.rail').getByRole('link').allTextContents(), ['Search Forest', 'Home', 'Messages', 'You'])
    // Messages, opened by its button: All and the one market profile's chip.
    await page.goto(at('app.forest.foundation', '/messages'))
    await page.getByRole('button', { name: 'Open your messages' }).click()
    const chips = page.getByRole('navigation', { name: 'Profiles' })
    await chips.waitFor()
    assert.deepEqual(await chips.getByRole('link').allTextContents(), ['All', 'tutor, Tutoring'])
    // No row and no page for connections, on You either.
    await page.goto(at('app.forest.foundation', '/you'))
    await page.getByRole('heading', { name: 'You' }).waitFor()
    assert.equal(await page.getByText(/People|Connection/).count(), 0)
  } finally {
    await d.context.close()
  }
})

test('a set-up person, no seed held, opens Your checks from You: the plain Your checks as the device remembers it, Face Verified with Delete your face, Face + ID not live yet, no Continue and nothing asked, in the shell with one mark; a tab left at an older setup step never sends them back into setup', async () => {
  const s = await services()
  const d = await remembering({ checks: ['face'], profiles: ['tutoring/tutor'], setup: 'done' })
  const { page } = d
  try {
    await notForSale(page, s)
    const asked = d.asked
    await page.goto(at('app.forest.foundation', '/you'))
    await page.getByRole('button', { name: /^Your checks/ }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify'))
    await page.getByRole('heading', { name: 'Your checks' }).waitFor()
    await page.getByRole('region', { name: 'Face', exact: true }).getByText('Verified', { exact: true }).waitFor()
    const id = page.getByRole('region', { name: 'Face + ID' })
    assert.equal(await id.getAttribute('aria-disabled'), 'true', 'dimmed')
    assert.equal(await id.getByText('Not live yet', { exact: true }).count(), 1)
    assert.deepEqual(await page.getByRole('main').getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.textContent)), ['Back', 'Delete your face'], 'nothing to press but Back and Delete your face, which asks nothing till its sheet’s press')
    assert.equal(await page.getByRole('button', { name: 'Continue' }).count(), 0, 'no Continue')
    assert.equal(await page.getByText(/credits/i).count(), 0, 'no word of credits')
    assert.equal(await page.locator('svg.mark:visible').count(), 1, 'one mark')
    assert.equal(await page.locator('.wordmark:visible').count(), 0, 'no second brand')
    assert.equal(d.asked, asked, 'no passkey asked')
    assert.equal(await page.locator('main.start-screen').count(), 0, 'never Start')
    // Back goes to You.
    await page.getByRole('button', { name: 'Back' }).click()
    await page.waitForURL(at('app.forest.foundation', '/you'))

    // A second tab, left at the first profiles while setup stood there; the first writes done; the second follows it, and its
    // own Continue writes no older step over it. Opened again, the app is home.
    await page.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('forest/app')!)
      localStorage.setItem('forest/app', JSON.stringify({ ...kept, setup: 'profiles' }))
    })
    const older = await d.context.newPage()
    await older.goto(at('app.forest.foundation', '/start/profiles'))
    await older.getByRole('heading', { name: 'Your first profiles' }).waitFor()
    await page.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('forest/app')!)
      localStorage.setItem('forest/app', JSON.stringify({ ...kept, setup: 'done' }))
    })
    await older.getByRole('button', { name: 'Continue' }).click()
    assert.equal(await setupOf(older), 'done', 'setup never goes back from done')
    await older.goto(at('app.forest.foundation', '/'))
    await older.getByRole('heading', { name: 'Profiles' }).waitFor()
    assert.equal(older.url(), at('app.forest.foundation', '/'), 'home, never a setup step')
    await older.close()
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('free face checks not open: the Face card is Face alone with the waitlist, nothing asked; no waitlist at the service leaves one line; a bad address gets one line, a good one the thanks, kept after a reload and never the email', async () => {
  const s = await services()
  const d = await remembering({ checks: [], setup: 'verify' })
  const { page } = d
  // The notify service's waitlist, stood in for: 404 while it has none, then 400 for no email and 202 for one.
  let has = false
  const emails: string[] = []
  try {
    await page.route(`${VERIFIER}/`, async (route) => {
      const response = await route.fetch({ url: `${s.verifier.address}/` })
      const offer = (await response.json()) as { face: object; id: object }
      await route.fulfill({ response, json: { ...offer, face: { ...offer.face, open: false }, id: { ...offer.id, forSale: false, price: null } } })
    })
    await page.route(`${NOTIFY}/v1/waitlist`, async (route) => {
      const cors = { 'access-control-allow-origin': '*' }
      const { email } = route.request().postDataJSON() as { email: string }
      emails.push(email)
      if (!has) return route.fulfill({ status: 404, headers: cors, json: { error: 'not_found' } })
      if (!email.includes('@')) return route.fulfill({ status: 400, headers: cors, json: { error: 'bad_request' } })
      return route.fulfill({ status: 202, headers: cors, json: { ok: true } })
    })
    const asked = d.asked
    await page.goto(at('app.forest.foundation', '/verify'))
    const face = page.getByRole('region', { name: 'Face', exact: true })
    const field = face.getByRole('textbox', { name: 'Your email' })
    await field.waitFor()
    assert.equal(await face.getByText("We're out of free face checks. Leave your email and we'll write once there are more.", { exact: true }).count(), 1)
    assert.equal(await field.getAttribute('placeholder'), 'you@email.com')
    assert.equal(await face.getByText(/Free|Full/).count(), 0, 'nothing at the right')
    assert.deepEqual(await face.getByRole('button').allTextContents(), ['Let me know'], 'no Take a selfie')
    assert.equal(await page.getByRole('region', { name: 'Face + ID' }).getByText('Not live yet', { exact: true }).count(), 1, 'Face + ID as it is')

    // No waitlist at the service: one line, no field; nothing kept, so a reload offers it again.
    await field.fill('ana@example.com')
    await face.getByRole('button', { name: 'Let me know' }).click()
    await face.getByText("We're out of free face checks.", { exact: true }).waitFor()
    assert.equal(await face.getByRole('textbox').count(), 0)
    has = true
    await page.reload()
    await field.waitFor()

    // A bad address: one line under the field, which stays.
    await field.fill('ana')
    await face.getByRole('button', { name: 'Let me know' }).click()
    await face.getByText("That doesn't look like an email.", { exact: true }).waitFor()
    assert.equal(await field.count(), 1)

    // A good one, by Enter: the field and button go for the thanks.
    await field.fill('ana@example.com')
    await field.press('Enter')
    await face.getByText("Thanks. We'll write once there are more.", { exact: true }).waitFor()
    assert.equal(await face.getByRole('textbox').count(), 0)
    assert.equal(await face.getByRole('button').count(), 0)
    assert.deepEqual(emails, ['ana@example.com', 'ana', 'ana@example.com'])

    // After a reload, the thanks again, asking nothing: the device keeps that it asked, never the email.
    await page.reload()
    await face.getByText("Thanks. We'll write once there are more.", { exact: true }).waitFor()
    assert.equal(await face.getByRole('textbox').count(), 0)
    assert.equal(emails.length, 3, 'nothing sent again')
    const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))
    assert.ok(kept.includes('"forest-app/waitlist":"asked"'))
    assert.ok(!kept.includes('ana@example.com'), 'the email is kept on the device')
    assert.equal(d.asked, asked, 'no passkey asked')
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('no seed held, nothing a person reaches asks the passkey or falls to Start; only a press does: Take a selfie, then Start, asks it; Get verified and Your checks say nothing of credits, the face card its icon, Face, Free and Take a selfie; on a laptop the brand once', async () => {
  const s = await services()
  const devices: Device[] = []
  try {
    // Set up, the face deleted since: every place drawn from what the device remembers, nothing asked.
    const d = await remembering({ checks: [], profiles: ['tutoring/tutor'], setup: 'done' })
    devices.push(d)
    const { page } = d
    await notForSale(page, s)
    await pagesAtDidit(page, s.verifier, '/face/session')
    const asked = d.asked
    for (const [path, shown] of [
      ['/', 'Profiles'],
      ['/messages', 'Messages'],
      ['/you', 'You'],
      ['/verify', 'Your checks'],
      [`/p/${encodeURIComponent('tutoring/tutor')}`, 'Tutoring'],
    ] as const) {
      await page.goto(at('app.forest.foundation', path))
      await page.getByRole('heading', { name: shown }).first().waitFor()
      assert.equal(await page.locator('main.start-screen').count(), 0, `${path}: never Start`)
      assert.equal(new URL(page.url()).pathname, path, `${path}: stays`)
    }
    assert.equal(d.asked, asked, 'no passkey asked by opening a screen')
    // The face card before a check: its icon, Face, Free at its right and Take a selfie, no word of credits.
    await page.goto(at('app.forest.foundation', '/verify'))
    const face = page.getByRole('region', { name: 'Face', exact: true })
    await face.getByRole('button', { name: 'Take a selfie' }).waitFor()
    assert.equal((await face.innerText()).replace(/\s+/g, ' ').trim(), 'Face Free Take a selfie')
    assert.equal(await page.getByText(/credits/i).count(), 0, 'no word of credits')
    await face.getByRole('button', { name: 'Take a selfie' }).click()
    await page.waitForURL(at('app.forest.foundation', '/verify/face'))
    await page.getByRole('checkbox', { name: s.offer.agree }).check()
    assert.equal(d.asked, asked, 'still nothing asked: Take a selfie opens the consent alone')
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.frameLocator('iframe[title="Your face check"]').locator('#through').waitFor()
    assert.equal(d.asked, asked + 1, 'Start’s press asked the passkey, once')

    // Someone new, at setup's first step: Get verified as the device remembers it, nothing asked, no word of credits, and on a
    // laptop the brand once, on its left.
    const n = await remembering({})
    devices.push(n)
    await notForSale(n.page, s)
    const newAsked = n.asked
    await n.page.goto(at('app.forest.foundation', '/'))
    await n.page.waitForURL(at('app.forest.foundation', '/verify'))
    await n.page.getByRole('heading', { name: 'Get verified' }).waitFor()
    await n.page.getByRole('button', { name: 'Take a selfie' }).waitFor()
    assert.equal(await n.page.getByRole('region', { name: 'Face + ID' }).getByText('Not live yet', { exact: true }).count(), 1, 'setup shows Face + ID, not live yet, while the ID check is not for sale')
    assert.equal(await n.page.getByText(/credits/i).count(), 0, 'no word of credits')
    assert.equal(await n.page.getByRole('button', { name: 'Continue' }).count(), 0, 'no Continue before a check is kept')
    const wide = await n.page.locator('.split > aside').isVisible()
    assert.equal(await n.page.locator('.wordmark:visible').count(), wide ? 1 : 0, 'the name once on a laptop, beside it')
    assert.equal(await n.page.locator('svg.mark:visible').count(), wide ? 1 : 0, 'the mark once on a laptop, beside it')
    assert.equal(n.asked, newAsked, 'nothing asked')
  } finally {
    for (const d of devices) await d.context.close()
    await s.stop()
  }
})

test('the app’s screens for a profile, posting and Messages: an offer posted with a photo, shown on Home, opened filled in, saved and removed; a conversation’s news counted until it is opened; each person’s first message carrying their handshake by itself and a later one none, no screen naming it; on the test network no +, no proof and no report anywhere; the lock’s button only waiting while the passkey is asked; the Review a first message opens, its score empty until set, posted carrying that handshake, opened filled in and removed; the other person’s page with their check, Review and Tell Forest; and on a phone from the start, New offer’s Post in view at its foot', async () => {
  const s = await services()
  const ada = await withPasskey('app.forest.foundation')
  const bea = await withPasskey('app.forest.foundation')
  const SELLER = 'goods-selling/seller'
  const BUYER = 'goods-selling/buyer'
  /** The app's screens on `page`, with its passkey in use, setup done and `profiles` remembered. */
  const inApp = (page: Page, checks: string[], profiles: string[]) =>
    page.evaluate(
      ([checks, profiles]) => {
        const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
        localStorage.setItem('forest/app', JSON.stringify({ passkey, checks, profiles, setup: 'done' }))
      },
      [checks, profiles] as const,
    )
  /** `label` started from the app's New profile screen on `page`, as a person starts one: in its market's sheet, Start. */
  const startIn = async (page: Page, label: string) => {
    const [market, role] = label.split('/') as [string, string]
    await page.goto(at('app.forest.foundation', '/new'))
    await page.getByRole('button', { name: market.replace('-', ' ').replace(/^./, (c) => c.toUpperCase()) }).click()
    const row = page.getByRole('dialog').getByRole('listitem').filter({ hasText: role.replace(/^./, (c) => c.toUpperCase()) })
    await row.getByRole('button', { name: 'Start' }).click()
    await row.getByLabel('Started').waitFor({ timeout: 60_000 })
  }
  try {
    // On a phone from the start, New offer's Post stays in view at its foot, scrolled or not, and the page itself does not scroll.
    const phone = await newDevice(browser, true, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    try {
      await phone.page.addInitScript((label) => localStorage.setItem('forest/app', JSON.stringify({ passkey: { id: 'x', kind: 'main' }, checks: ['face'], profiles: [label], setup: 'done' })), SELLER)
      await phone.page.goto(at('app.forest.foundation', `/p/${encodeURIComponent(SELLER)}/post`))
      const postIt = phone.page.getByRole('button', { name: 'Post', exact: true })
      await postIt.waitFor()
      const inView = async () => {
        const box = (await postIt.boundingBox())!
        return box.y >= 0 && box.y + box.height <= 844
      }
      assert.ok(await inView(), 'Post in view at the top')
      await phone.page.locator('.shell-main').evaluate((main) => main.scrollTo(0, main.scrollHeight))
      assert.ok(await inView(), 'Post in view at the end')
      assert.equal(await phone.page.evaluate(() => document.scrollingElement!.scrollHeight), 844, 'the page itself the screen high')
    } finally {
      await phone.context.close()
    }

    // Ada: an ID check, its signatures kept with their facts, the stock bought; a seller started in the app.
    await readAndPick(ada.page)
    await payOnStripe(ada.page, s.verifier)
    await open('app.forest.foundation', ada.page)
    await takeCheck(ada.page, s.verifier, 'ada')
    for (const step of ['id-finish', 'id-redeem', 'run-start', 'id-keep', 'credits-stock']) await runStep(ada.page, step)
    await inApp(ada.page, ['face', 'id'], [])
    await startIn(ada.page, SELLER)
    await open('app.forest.foundation', ada.page)
    await press('in-use', 'passkey', { page: ada.page })
    await ada.page.selectOption('#feedback-label', SELLER)
    const sellerRead = await runStep(ada.page, 'feedback-read')
    const seller = lineOf(sellerRead, "this profile's folder: ")!
    assert.ok(seller, sellerRead.join('\n'))

    // Bea: a face check, the stock bought; a buyer started in the app.
    await firstRunThrough(bea.page, s.verifier, 'bea')
    await runStep(bea.page, 'credits-stock')
    await inApp(bea.page, ['face'], [])
    await startIn(bea.page, BUYER)
    await open('app.forest.foundation', bea.page)
    await press('in-use', 'passkey', { page: bea.page })

    // Ada's profile: nothing read before the passkey; then no offer yet.
    const page = ada.page
    const profile = at('app.forest.foundation', `/p/${encodeURIComponent(SELLER)}`)
    await page.goto(profile)
    await page.getByRole('button', { name: 'Show my offers' }).click()
    await page.getByText('No offers yet.').waitFor()
    const places = page.getByRole('navigation', { name: 'Forest' })

    // A new offer: the fields as the market asks, each label above its field; a field shows once it applies.
    await page.getByRole('link', { name: 'New offer' }).click()
    await page.getByRole('heading', { name: 'New offer' }).waitFor()
    assert.equal(await page.getByLabel('Kind').count(), 0, 'Kind waits for Clothing')
    await page.getByLabel('Title').fill('Wool coat')
    await page.getByLabel('Description').fill('Worn twice.')
    await page.getByLabel('Category').selectOption('clothing')
    await page.getByLabel('Kind').selectOption('accessories')
    await page.getByLabel('Condition').selectOption('like-new')
    await page.getByLabel('Price', { exact: true }).fill('40')
    await page.getByLabel('Currency').selectOption('EUR')
    // A real picture: a part of this page, as a JPEG.
    const picture = await page.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 120, height: 90 } })
    await page.locator('.add-photo input').setInputFiles({ name: 'coat.jpg', mimeType: 'image/jpeg', buffer: picture })
    await page.getByRole('img', { name: 'Photo 1' }).waitFor()
    const files = sent.filter((r) => r.startsWith(`PUT ${HOST}/v1/files/`)).length
    await page.getByRole('button', { name: 'Post', exact: true }).click()
    await page.waitForURL(profile)
    const coat = page.getByRole('link', { name: /^Wool coat/ })
    await coat.waitFor()
    assert.match((await coat.textContent())!, /40/)
    assert.equal(sent.filter((r) => r.startsWith(`PUT ${HOST}/v1/files/`)).length, files + 1, 'its photo sent as a file')
    await coat.locator('img').waitFor()
    assert.match((await coat.locator('img').getAttribute('src'))!, /^blob:/, 'its photo, read back, shown from memory')

    // Home: the profile's card opens it, the offer listed there.
    await places.getByRole('link', { name: 'Home' }).click()
    await page.getByRole('main').getByRole('link', { name: /^Goods selling/ }).click()
    await page.waitForURL(profile)

    // Pressed, it opens filled in, as Edit offer: saved under its own id.
    await page.getByRole('main').getByRole('link', { name: /^Wool coat/ }).click()
    await page.getByRole('heading', { name: 'Edit offer' }).waitFor()
    assert.equal(await page.getByLabel('Title').inputValue(), 'Wool coat')
    assert.equal(await page.getByLabel('Condition').inputValue(), 'like-new')
    assert.equal(await page.getByRole('img', { name: 'Photo 1' }).count(), 1, 'its photo kept')
    await page.getByLabel('Title').fill('Wool coat, warm')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForURL(profile)
    await page.getByRole('link', { name: /^Wool coat, warm/ }).waitFor()
    assert.equal(await page.getByRole('link', { name: /^Wool coat/ }).count(), 1, 'one offer, changed')

    // Removed on a second tap.
    await page.getByRole('link', { name: /^Wool coat, warm/ }).click()
    const remove = page.getByRole('button', { name: 'Remove offer' })
    await remove.click()
    await page.getByRole('button', { name: 'Tap again to remove' }).click()
    await page.waitForURL(profile)
    await page.getByText('No offers yet.').waitFor()

    // Bea writes to Ada's seller, from the test page, with no handshake, as an AI app writes. Ada's
    // Messages counts it as news, on the rail, until it is opened.
    await bea.page.selectOption('#feedback-label', BUYER)
    await bea.page.fill('#feedback-folder', seller)
    await runStep(bea.page, 'feedback-start')
    await places.getByRole('link', { name: /^Messages/ }).click()
    await places.getByRole('link', { name: /^Messages\s*, 1 with news$/ }).waitFor()
    const row = page.getByRole('main').getByRole('link', { name: /Hello\./ }).first()
    await row.click()
    await page.waitForURL(/\/messages\/goods-selling%2Fseller\/[^/]+$/)
    const thread = page.url()
    await places.getByRole('link', { name: 'Messages', exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Review', exact: true }).count(), 0, 'no Review before their handshake')
    // On the test network a conversation shows no proof: no + before the message (screens/hidden.ts).
    assert.equal(await page.getByRole('button', { name: 'Add' }).count(), shows('proofs') ? 1 : 0, 'the + only where proofs show')
    // Ada answers twice: the first message carries her handshake by itself, the second none, and no screen says so.
    await page.getByRole('textbox', { name: 'Message' }).fill('Hi Bea, it is still here.')
    await page.getByRole('button', { name: 'Send' }).click()
    await page.locator('.bubble.mine', { hasText: 'Hi Bea, it is still here.' }).waitFor()
    await page.getByRole('textbox', { name: 'Message' }).fill('It is a warm one.')
    await page.getByRole('button', { name: 'Send' }).click()
    await page.locator('.bubble.mine', { hasText: 'It is a warm one.' }).waitFor()
    assert.equal(await page.getByText(/shook hands|shake hands|handshake/i).count(), 0, 'no word of handshakes')

    if (shows('proofs')) {
      // A proof: the + sheet, then the facts of the ID check, none ticked; Send proof off until one is.
      await page.getByRole('button', { name: 'Add' }).click()
      await page.getByRole('dialog').getByRole('button', { name: /^Proof/ }).click()
      const facts = page.getByRole('dialog', { name: 'Show a fact from your ID' })
      const first = facts.getByRole('checkbox', { name: /First name/ })
      await first.waitFor()
      assert.ok(await facts.getByRole('checkbox').evaluateAll((boxes) => boxes.every((b) => !(b as HTMLInputElement).checked)), 'every tick empty')
      const send = facts.getByRole('button', { name: 'Send proof' })
      assert.ok(await send.isDisabled())
      await first.check()
      await send.click()
      await page.getByText('You showed your first name', { exact: true }).waitFor({ timeout: 120_000 })
    }

    // Read on the test page: one handshake of Ada's in the conversation, with her first message.
    await open('app.forest.foundation', page)
    await press('in-use', 'passkey', { page })
    await page.selectOption('#feedback-label', SELLER)
    const adaRead = await runStep(page, 'feedback-read')
    assert.equal(adaRead.filter((l) => / from this profile: a handshake that does not hold: this profile gave it$/.test(l)).length, 1, adaRead.join('\n'))
    assert.ok(adaRead.includes('  the last that holds from them: none'), adaRead.join('\n'))

    // Bea: Messages reloaded, with no press to ask the passkey from: the lock's cue alone, nothing behind it.
    await inApp(bea.page, ['face'], [BUYER])
    await bea.page.goto(at('app.forest.foundation', '/messages'))
    await bea.page.getByRole('button', { name: 'Open your messages' }).waitFor()
    assert.equal(await bea.page.locator('.talk-chips, .talk-row').count(), 0, 'no chips and no list while locked')
    // Opened from Home by a press on Messages: the passkey asked at once. While its window is up, the
    // cue only waits: the lock, and its button off with its words, no mark and nothing turning.
    await bea.page.goto(at('app.forest.foundation', '/'))
    await bea.page.evaluate(() => {
      const get = navigator.credentials.get.bind(navigator.credentials)
      let go = () => {}
      const held = new Promise<void>((r) => (go = r))
      ;(globalThis as unknown as { passkeyGo: () => void }).passkeyGo = go
      navigator.credentials.get = async (options) => {
        await held
        return get(options)
      }
    })
    await bea.page.getByRole('navigation', { name: 'Forest' }).getByRole('link', { name: /^Messages/ }).click()
    // The press asks at once: the button goes off as the ask starts, and stays so while it waits.
    const waiting = bea.page.locator('.locked button[disabled]')
    await waiting.waitFor()
    assert.equal(await waiting.textContent(), 'Open your messages', 'the button waits with its words while the passkey is asked')
    assert.deepEqual([await bea.page.locator('.locked').count(), await bea.page.locator('.loader, [role="status"]').count()], [1, 0], 'one cue, and no mark loading')
    await bea.page.evaluate(() => (globalThis as unknown as { passkeyGo: () => void }).passkeyGo())
    // Then the conversations; Ada's first message carried her handshake, so Bea can review her.
    await bea.page.locator('.talk-row').first().click()
    await bea.page.locator('.bubble', { hasText: 'It is a warm one.' }).waitFor()
    await bea.page.getByRole('link', { name: 'Review', exact: true }).waitFor()
    if (shows('proofs')) {
      // Their side checks the proof by itself and shows the name only once it holds, from Ada's ID check.
      await bea.page.getByText('From their ID check').waitFor({ timeout: 60_000 })
      assert.deepEqual(await bea.page.locator('.proof-card', { hasText: 'From their ID check' }).locator('.mute').textContent(), 'First name')
    } else assert.equal(await bea.page.locator('.proof-card, .fact-line').count(), 0, 'no proof shown')
    assert.equal(await bea.page.getByText(/shook hands|shake hands|handshake/i).count(), 0, 'no word of handshakes')
    // Bea answers: her first message carries her handshake.
    await bea.page.getByRole('textbox', { name: 'Message' }).fill('Great, I will take it.')
    await bea.page.getByRole('button', { name: 'Send' }).click()
    await bea.page.locator('.bubble.mine', { hasText: 'Great, I will take it.' }).waitFor()

    // Ada: Bea's handshake holds, so Review shows. The score starts empty and Post review waits for it.
    // A conversation reloaded while locked: the same cue, then the conversation.
    await page.goto(thread)
    await page.getByRole('button', { name: 'Open your messages' }).click()
    await page.locator('.bubble', { hasText: 'Great, I will take it.' }).waitFor()
    await page.getByRole('link', { name: 'Review', exact: true }).click()
    await page.getByRole('heading', { name: 'Your review' }).waitFor()
    const post = page.getByRole('button', { name: 'Post review' })
    assert.ok(await post.isDisabled(), 'nothing posted before a score')
    assert.equal(await page.getByRole('slider', { name: 'Score out of 10' }).getAttribute('aria-valuetext'), 'Not set')
    assert.equal(await page.getByRole('link', { name: 'Report this profile' }).count(), shows('reports') ? 1 : 0, 'Report only where reports show')
    await page.getByRole('slider', { name: 'Score out of 10' }).fill('9')
    await page.getByRole('textbox', { name: 'Say more, if you want' }).fill('Kind and quick.')
    await post.click()
    await page.waitForURL(thread)

    // The review carries the handshake Bea's first message gave, as read on the test page.
    await open('app.forest.foundation', page)
    await press('in-use', 'passkey', { page })
    await page.selectOption('#feedback-label', SELLER)
    const listed = await runStep(page, 'feedback-list')
    const review = listed[listed.indexOf('reviews: 1') + 2]
    assert.ok(/^ {2}\{/.test(review ?? '') && review!.includes('"score":"9"') && /"handshake":"[A-Za-z0-9_-]{1000,}"/.test(review!), listed.join('\n').slice(0, 2000))

    // Opened again: filled in, Save, and Remove my review on a second tap.
    await page.goto(thread)
    await page.getByRole('button', { name: 'Open your messages' }).click()
    await page.getByRole('link', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'Save' }).waitFor()
    assert.equal(await page.getByRole('slider', { name: 'Score out of 10' }).getAttribute('aria-valuetext'), '9 out of 10')
    assert.equal(await page.getByRole('textbox', { name: 'Say more, if you want' }).inputValue(), 'Kind and quick.')
    await page.getByRole('button', { name: 'Remove my review' }).click()
    await page.getByRole('button', { name: 'Tap again to remove' }).click()
    await page.waitForURL(thread)
    await page.getByRole('link', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'Post review' }).waitFor()

    if (shows('reports')) {
      // A report, from the review: sent, listed as written by this profile, then removed.
      await page.getByRole('link', { name: 'Report this profile' }).click()
      await page.getByRole('heading', { name: 'Report' }).waitFor()
      await page.getByText('This profile is fake or a scam').waitFor()
      await page.getByRole('button', { name: 'Send report' }).click()
      await page.waitForURL(thread)
      await page.goto(`${profile}/reviews?by=me`)
      await page.getByRole('button', { name: 'Show the reviews' }).click()
      await page.getByText('Your report').waitFor()
      // Tell Forest: a sheet with the address and the line naming the report, each to copy; no mail app.
      await page.getByRole('button', { name: 'Tell Forest about this report' }).click()
      const tellReport = page.getByRole('dialog', { name: 'Tell Forest' })
      await tellReport.getByText('support@forest.foundation', { exact: true }).waitFor()
      assert.match((await tellReport.locator('.copy-box.clip strong').textContent())!, /^About my report about the profile \S+, written \d{4}-\d{2}-\d{2}$/)
      await page.keyboard.press('Escape')
      await tellReport.waitFor({ state: 'detached' })
      await page.goto(`${thread}/report`)
      await page.getByRole('button', { name: 'Open' }).click()
      await page.getByRole('button', { name: 'Remove my report' }).click()
      await page.getByRole('button', { name: 'Tap again to remove' }).click()
      await page.waitForURL(thread)
    } else {
      // No report anywhere: its address opens the review, and Written by you lists none.
      await page.goto(`${thread}/report`)
      await page.getByRole('heading', { name: 'Your review' }).waitFor()
      assert.equal(await page.getByRole('heading', { name: 'Report' }).count(), 0, 'no report page')
      await page.goto(`${profile}/reviews?by=me`)
      await page.getByRole('button', { name: 'Show the reviews' }).click()
      await page.getByText('You have written no reviews from this profile.').waitFor()
      await page.goto(thread)
      await page.getByRole('button', { name: 'Open your messages' }).click()
    }

    // The other person's page: their face check, as their folder shows it, Review, and Tell Forest; Report only where reports show.
    await page.locator('.who').click()
    await page.waitForURL(`${thread}/person`)
    await page.locator('.person-chips').getByText('Face', { exact: true }).waitFor()
    // Tell Forest: a sheet with the address and the line naming the profile, each to copy; no mail link anywhere.
    assert.equal(await page.locator('a[href^="mailto:"]').count(), 0, 'no mail link')
    await page.getByRole('button', { name: 'Tell Forest about this', exact: true }).click()
    const tellPerson = page.getByRole('dialog', { name: 'Tell Forest' })
    await tellPerson.getByText('support@forest.foundation', { exact: true }).waitFor()
    assert.match((await tellPerson.locator('.copy-box.clip strong').textContent())!, /^About the profile \S+ in Goods selling$/)
    await page.keyboard.press('Escape')
    await tellPerson.waitFor({ state: 'detached' })
    await page.getByRole('link', { name: 'Message', exact: true }).waitFor()
    await page.getByRole('link', { name: 'Review', exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Report this profile' }).count(), shows('reports') ? 1 : 0, 'Report only where reports show')

    // Messages keeps its filter: opened at All, a conversation and their page, then Back twice, is All again, never the
    // conversation's own profile chip; a chip picked is carried through both and back; the Messages tab opens on All.
    const chips = page.locator('.talk-chips a')
    const picked = /\?p=goods-selling%2Fseller$/
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(thread)
    await page.locator('.thread-head').getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/messages'))
    assert.deepEqual(await chips.evaluateAll((as) => as.map((a) => a.getAttribute('aria-current'))), ['page', null], 'All, as Ada left it')
    await chips.nth(1).click()
    await page.waitForURL(picked)
    await page.locator('.talk-row').first().click()
    await page.waitForURL(/\/messages\/goods-selling%2Fseller\/[^/?]+\?p=goods-selling%2Fseller$/)
    await page.locator('.who').click()
    await page.waitForURL(/\/person\?p=goods-selling%2Fseller$/)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(/\/messages\/goods-selling%2Fseller\/[^/?]+\?p=goods-selling%2Fseller$/)
    await page.locator('.thread-head').getByRole('button', { name: 'Back', exact: true }).click()
    await page.waitForURL(at('app.forest.foundation', '/messages?p=goods-selling%2Fseller'))
    assert.deepEqual(await chips.evaluateAll((as) => as.map((a) => a.getAttribute('aria-current'))), [null, 'page'], 'the chip Ada picked')
    await places.getByRole('link', { name: /^Messages/ }).click()
    await page.waitForURL(at('app.forest.foundation', '/messages'))
    assert.deepEqual(await chips.evaluateAll((as) => as.map((a) => a.getAttribute('aria-current'))), ['page', null], 'the tab opens on All')
    // The tab reads the conversations again: let it finish before the devices close.
    await page.locator('.talk-row').first().waitFor()
    await page.waitForLoadState('networkidle')
  } finally {
    await ada.context.close()
    await bea.context.close()
    await s.stop()
  }
})

/**
 * The verifier's answers at `path` on `page`, their page moved to Didit's own origin, as the real
 * verifier's are, Didit's own: the test verifier's stand-in for Didit answers pages of its own.
 */
async function pagesAtDidit(page: Page, verifier: Verifier, path: string) {
  await page.route(`${VERIFIER}${path}`, async (route) => {
    const response = await route.fetch({ url: `${verifier.address}${path}` })
    const said = (await response.json()) as { url?: string }
    await route.fulfill({ response, json: { ...said, ...(said.url && { url: `${DIDIT}${new URL(said.url).pathname}` }) } })
  })
}

/** What a step pressed earlier says once it is done: its lines. */
async function linesOf(page: Page, output: string) {
  await page.waitForFunction((id) => !['', '…'].includes(document.getElementById(id)!.textContent!), output)
  const lines = (await page.textContent(`#${output}`))!.split('\n')
  assert.ok(!lines.some((l) => l.startsWith('ERROR')), lines.join('\n'))
  return lines
}

test("the test page in frames: the face check taken in one, Didit's page saying it is through closing it; the ID check paid on the verifier's own payment page in one, payment_done heard from it alone, and the check taken in one; a page the CSP does not frame goes by the door", async () => {
  const s = await services()
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  const home = at('app.forest.foundation', '/test')
  try {
    // The face check, in a frame: Didit's page says it is ready, then that the person is through.
    await pagesAtDidit(page, s.verifier, '/face/session')
    await readAndTick(page)
    await page.click('#run-frame')
    const face = page.frameLocator('#run-check-frame')
    await face.locator('#through').waitFor()
    const faceSession = new URL((await page.getAttribute('#run-check-frame', 'src'))!).pathname.split('/').at(-1)!
    assert.equal(await page.getAttribute('#run-check-frame', 'allow'), 'camera; microphone; fullscreen; autoplay; encrypted-media')
    s.verifier.face(faceSession, 'flo')
    await face.locator('#through').click()
    const through = await linesOf(page, 'run-frame-out')
    assert.ok(through.includes('its page says the person is through: finish the check (3), which says how it went'), through.join('\n'))
    assert.ok(await page.isHidden('#run-check-frame'), 'the frame closed')
    assert.equal(page.url(), home, 'the person never left the page')
    assert.match(lineOf(await runStep(page, 'run-finish'), 'signature: ')!, /^by the face key/)

    // The ID check paid in a frame: the verifier's own page, Stripe's form in it.
    await pagesAtDidit(page, s.verifier, '/id/session')
    await readAndPick(page)
    await page.click('#id-pay-frame')
    const pay = page.frameLocator('#id-pay-view')
    await pay.locator('#pay').waitFor()
    const [address, secret] = (await page.getAttribute('#id-pay-view', 'src'))!.split('#')
    assert.equal(address, `${VERIFIER}/id/pay`, "the verifier's own page")
    assert.equal(await page.getAttribute('#id-pay-view', 'allow'), 'payment')
    const checkout = secret!.split('_secret_')[0]!
    await page.evaluate(() => window.postMessage('payment_done', '*'))
    await page.waitForTimeout(300)
    assert.equal(await page.textContent('#id-pay-frame-out'), '…', "payment_done from the app's own page is not the verifier's: still paying")
    s.verifier.pay(checkout)
    await pay.locator('#pay').click()
    const paid = await linesOf(page, 'id-pay-frame-out')
    assert.ok(paid.includes('its page says the person has paid: open the check (3 or 3b)'), paid.join('\n'))
    assert.ok(await page.isHidden('#id-pay-view'))
    assert.equal(page.url(), home)
    assert.match(await nextId(page), /^3, open the check and go to its page\./)

    // The check in a frame.
    await page.click('#id-open-frame')
    const check = page.frameLocator('#id-check-frame')
    await check.locator('#through').waitFor()
    s.verifier.id(new URL((await page.getAttribute('#id-check-frame', 'src'))!).pathname.split('/').at(-1)!, 'flo')
    await check.locator('#through').click()
    const checked = await linesOf(page, 'id-open-frame-out')
    assert.ok(checked.includes('its page says the person is through: finish the check (4), which says how it went'), checked.join('\n'))
    assert.equal(page.url(), home)
    const finished = await runStep(page, 'id-finish')
    assert.ok(finished.some((l) => /^signature: by the ID key/.test(l)), finished.join('\n'))
    assert.equal(s.verifier.hold(checkout), 'taken')
    await page.unroute(`${VERIFIER}/face/session`)
    await page.unroute(`${VERIFIER}/id/session`)

    // A check's page the CSP does not frame never answers: after its time, the person goes to it by the door.
    const e = await withPasskey('app.forest.foundation')
    try {
      await readAndTick(e.page)
      const before = refused.length
      await Promise.all([e.page.waitForURL(`${CHECK_PAGE}/**`, { timeout: 40_000 }), e.page.click('#run-frame')])
      const blocked = refused.splice(before)
      assert.ok(blocked.length > 0 && blocked.every((r) => r.startsWith(`frame-src ${CHECK_PAGE}`)), blocked.join('\n'))
    } finally {
      await e.context.close()
    }
  } finally {
    await d.context.close()
    await s.stop()
  }
})

test('the notice on top of every screen: the index’s words as text, read once a page load without holding up Start, kept for the session so a reload shows them at once, gone when the index sets none; on a phone and a laptop the shell still fits the window under it, with no second scroll', async () => {
  const d = await withPasskey('app.forest.foundation')
  const { page } = d
  const WORDS = '<b>Test network.</b> Everything made here is deleted before launch, and the offers you find are tests.'
  // The index's answer at GET /, held until the test lets it go, standing in for https://index.forest.foundation.
  let answer: { notice: string | null } = { notice: WORDS }
  let release = () => {}
  let held = Promise.resolve()
  const reads: string[] = []
  await page.route(`${INDEX}/`, async (route) => {
    reads.push(route.request().headers().accept ?? '')
    await held
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { name: 'index', ...answer } })
  })
  const hold = () => (held = new Promise<void>((r) => (release = r)))
  const strip = page.locator('#root > .strip')
  /** Where the strip, the shell and the page stand in the window. */
  const fit = () =>
    page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect() ?? null
      return { window: innerHeight, width: innerWidth, page: document.documentElement.scrollHeight, strip: box('.strip'), shell: box('.shell'), tabs: box('.tabs') }
    })
  try {
    // Start, the read held: Start draws, and its button works, with no strip yet.
    hold()
    await page.goto(at('app.forest.foundation', '/'))
    await page.getByRole('button', { name: 'Start', exact: true }).waitFor()
    assert.equal(await strip.count(), 0)
    release()
    await strip.waitFor()
    assert.equal(await strip.textContent(), WORDS, 'the words as text')
    assert.equal(await strip.locator('b').count(), 0, 'never markup')
    assert.deepEqual(reads, ['application/json'], 'one read a page load, asked for as JSON')
    let at0 = await fit()
    assert.equal(at0.strip!.top, 0)
    assert.equal(at0.strip!.width, at0.width, 'full width')

    // Reloaded: the words kept for the session show before the index answers.
    hold()
    await page.reload()
    await strip.waitFor()
    assert.ok(await page.evaluate(() => sessionStorage.getItem('forest-app/notice') !== null))
    release()

    // Inside the shell, on a laptop and on a phone: the shell fills what the strip leaves, the tabs whole, and the page does not scroll.
    await page.evaluate(() => {
      const [passkey] = JSON.parse(localStorage.getItem('forest-test/passkeys')!)
      localStorage.setItem('forest/app', JSON.stringify({ passkey, checks: ['face'], stands: { face: false, id: 'none' }, profiles: [], setup: 'done' }))
    })
    for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size)
      await page.goto(at('app.forest.foundation', '/'))
      await strip.waitFor()
      await page.locator('.shell').waitFor()
      at0 = await fit()
      assert.equal(at0.page, at0.window, `no second scroll at ${size.width}`)
      assert.ok(Math.abs(at0.shell!.top - at0.strip!.bottom) < 1 && Math.abs(at0.shell!.bottom - at0.window) < 1, `the shell under the strip, to the window's foot, at ${size.width}`)
      if (size.width < 900) assert.ok(at0.tabs!.bottom <= at0.window + 0.5, 'the tabs whole')
    }

    // The index sets none: the strip goes, from the session too, and the shell takes the whole window.
    answer = { notice: null }
    await page.goto(at('app.forest.foundation', '/'))
    await strip.waitFor({ state: 'detached' })
    at0 = await fit()
    assert.equal(at0.shell!.top, 0)
    assert.equal(at0.shell!.bottom, at0.window)
    assert.equal(await page.evaluate(() => sessionStorage.getItem('forest-app/notice')), null)
  } finally {
    await d.context.close()
  }
})

test('nothing was written but by the first run, its credits, the ID check, the verified profile, the listings, People, the reviews and reports, morning emails, a backup in the screens and the screens’ checks, nothing left this machine, nothing was refused: every request a GET but theirs to the verifier, the host and the notify service, all answered here, none refused by the CSP but the frame the frames’ test means it to refuse', () => {
  assert.ok(sent.length > 0)
  for (const request of sent) {
    const [method, address] = request.split(' ') as [string, string]
    const url = new URL(address)
    // A listing's photo goes up as a file: PUT /v1/files/<sha256> at the host.
    const file = method === 'PUT' && url.origin === HOST && /^\/v1\/files\/[0-9a-f]{64}$/.test(url.pathname)
    // Turning morning emails off is a DELETE at the notify service.
    const off = method === 'DELETE' && url.origin === NOTIFY && url.pathname === '/v1/emails'
    if (method !== 'GET' && !file && !off) assert.ok(method === 'POST' && [VERIFIER, HOST, NOTIFY].includes(url.origin), request)
    assert.ok(url.port === String(port) || [HOST, VERIFIER, NOTIFY, INDEX, CHECK_PAGE, STRIPE_PAGE, ID_STRIPE_PAGE, DIDIT, STRIPE_JS].includes(url.origin), request)
  }
  assert.ok(sent.some((r) => r.startsWith(`POST ${VERIFIER}/`)) && sent.some((r) => r.startsWith(`POST ${HOST}/`)), 'the first run and the verified profile wrote')
  assert.ok(sent.some((r) => r === `POST ${VERIFIER}/id/payment`) && sent.some((r) => r.startsWith(`GET ${ID_STRIPE_PAGE}/`)), 'the ID check paid')
  assert.ok(sent.includes(`POST ${NOTIFY}/v1/emails`) && sent.includes(`DELETE ${NOTIFY}/v1/emails`), 'morning emails turned on and off')
  assert.ok(sent.includes(`GET ${INDEX}/`), 'the index asked')
  assert.deepEqual(refused, [])
})
