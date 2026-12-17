# The pages at app.forest.foundation

`test-page/` holds four pages. The root, `index.html`, served at app.forest.foundation and at every
path without a dot, draws the app's screens (`screens/README.md`); the other three are bare, with no design. Every
page links the tab icon, the landing page's own, `public/icon.svg` and `public/icon-180.png`, which
are served as files from the page's own address, as the policy's `img-src 'self'` allows.

## The test page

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
   Or, 2b, take it here, in a frame below the button (`inside/README.md`, The checks, In a frame): once its page says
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

What must survive the trip is kept on the device (`inside/README.md`, What a device keeps), and nothing kept is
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

The payment and the choice are kept, locked, before Stripe's page opens (`inside/README.md`, What a device keeps), and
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
(`inside/README.md`, Connecting an AI app): anyone can make up a link, and only its connector can check it. It shows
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
works in every browser (`inside/README.md`, Limits). The
Vercel project builds this repo's root, on Node 24.

## The proofs page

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
- **One thread, two or four.** The app proves on up to four threads (`inside/README.md`, Proofs). One thread is the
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

## Limits

- **The test page posts photos as picked:** only Post makes them ready (`readyPhoto`), so a phone's
  photo that says where it was taken is refused there. An AI app adds none (`connector/README.md`).
- **A browser with no `navigator.locks` gives the test page's turns to one page only:** two of its
  pages open at once can still each write the credits text over the other's, the one saved last
  winning.
