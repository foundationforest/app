# The cast

Made-up test people on the live host (https://host.forest.foundation), so the index
(https://index.forest.foundation) has something in every market it plays until the real launch.
Everything Forest holds before the real launch is wiped then; the cast can be played again after a
wipe.

## What it is

A recipe, not a list (`recipe.ts`). One number, the size, is how many of the 100 cities in
`cities.ts` it fills, spread across the world. It plays every market but the four the test network
drops: stays-free, home-gardening, home-cleaning and volunteering. For each city:

- one offer in each market that takes a place, and one request in language-exchange;
- two locals, each holding the asking side in every market that takes a place, posting a request
  in two of them and reviewing the city's offers.

Online, scaled by the size: 40 developers and 10 clients in software-development, 40 tutors and 10
students in tutoring. Clients and students post requests and review.

Reviews score mostly 7 to 10, some 4 to 6; about 1 offer in 5 gets none, and about 1 in 3 reviews a
local back. Offers in markets with a photo field carry one drawn photo that says "test". Size 100
is 1,000 people.

It was first played with those four too: 1,400 people. A local still draws its two markets from all
of them, and posts only in those it plays, so every listing the cast keeps has the id and path it
had; a local whose draw fell in a dropped market posts one request, or none.

Each listing title and each review text ends " (test)": that is the only mark. Every listing is
checked against its shape before it is written.

No title repeats among a market's offers, or among its requests, so the lists do not look made up
at a glance. A listing with a place names its city in the title ("Furniture assembly in Lagos
(test)"); an online one differs by what it offers; goods-selling is a different item each time, with
no city. The recipe takes a pool's titles in turn, one for each listing of a market and side
(`words.ts` says how many each pool needs); descriptions repeat, and `test/cast.test.ts` checks it
all at 100 cities.

Each person's seed comes from `CAST_SECRET` and their id (`hkdf(secret, "cast/person/<id>", 32)`),
and their face check is the real verifier's code run here, with its stand-ins for Didit
(`test/verifier.ts`), under that secret, signing as "Forest test people, not real". Whoever holds
the secret can make test people and credits: keep it out of the repo and the logs.

## Playing it

Node 24, `./standard.sh` and `npm ci` first. Then, with `CAST_SECRET` in the environment:

```
./cast.sh people 100       # face checks, gifts, profiles and listings
./cast.sh reviews 100      # the reviews, each handshake signed by hand
./cast.sh refresh 100      # the listings written again where the recipe's words changed
./cast.sh refresh 100 --mix  # every listing written again, the markets and cities in turn
./cast.sh prove first 100  # proofs of the people who review: their reviews count
./cast.sh prove back 100   # proofs of the offers that review back
./cast.sh prove rest 100   # last, optional: proofs of everyone else
./cast.sh status           # the index: counted, listings, offers with a rating
./cast.sh unlist stays-free home-gardening home-cleaning volunteering
                           # the cast's listings in those markets removed, no folder closed
```

`refresh` reads each person's folder and writes a listing again, at its own id, only where its
body is not the recipe's: so the reviews that name it still find it, its photo is the same file, and
a second run writes nothing. A listing the folder lacks is left to `people`. Run it after the recipe's
words change.

The index's Newest shows the listings written last first, so a run that writes market by market
leaves one market on its first page. `refresh --mix` writes every listing the folders hold again, with
the same words, ids and paths, in rounds that take each market and side in turn from cities far
apart (`mix.ts`), the first rounds last: the first page of each side then holds every market. All
but the last 150 people go side by side; those go one at a time, as workers side by side drift
apart. The app sends nothing a host already holds as it is, so a listing already as the recipe has
it is removed and then written: the delete is free, the write paid as any, and an index pass that
falls between the two misses it once. A stop between them leaves it removed; `people` lists it
again.

The index shows a market only while it lists something, so a market unlisted is gone from it. The
profiles and their reviews stay. `unlist` finds the cast's listings from the recipe of the markets
named alone, the four dropped included, as they were first played. Playing `people` again lists
nothing in those four, but it would list again a market the cast still plays.

Each step runs 6 workers, proofs 3 as they share the cores (`--workers n`), and skips what is already there: run it again to finish
what a stop left undone. Each person's stock is kept in `.cast/keepers/` (not committed); a
lost file loses only those pieces. The log is `.cast/log.txt`.

## The greeter

A new person finds Forest full of test people and their own conversations empty. The greeter writes
to them, so they can try a whole deal alone: a message, a reply, a review each way.

- Who: each market profile that counts at the index under a verifier key other than the cast's, once
  per profile id, ever, on the greeter's first round after it counts. Never a test person, People,
  the Profiles folder, or a market the test network drops (stays-free, home-gardening, home-cleaning,
  volunteering).
- When: the index reads the host every 30 seconds and counts a new profile in the same pass, and a
  greeter's round starts 15 seconds after the last one ends, so the message is at the host within
  about 50 seconds of the profile's start, half that on average, later when a round has many to
  greet. The log says it for each: `greeted <id>, <n> s after its start`.
- The first message, one line ending " (test)", carrying the test person's handshake, so the person
  can review them with nothing else to do: a request or an offer, as someone on the other side of
  that market would write, never a welcome. With a listing, about it and naming it, from the nearest
  test city where it has a place, else online: "Hi! My exams are in a few weeks and I'm honestly
  falling behind. Could you do a couple of evenings a week until then? (test)" to a tutor. With none,
  about the test person's own listing, named in it: a request to a profile that offers, an offer to
  one that asks ("Hey! I do repairs around the house and have a few free mornings this week.
  Anything that needs fixing? (test)"), a partner's request in language-exchange. A test person
  greets 3 before a farther one takes over.
- Its words (`greet-words.ts`): one line for each kind of sender, written as a person would write
  it. Where one line fits both the person's listing and the sender's own, it is one; where it
  doesn't ("is this still available?" fits only someone else's), the sender has one for each.
- On their first reply, one answer: "Thanks for writing back! To be honest, I'm a test person, so
  this is as far as our chat goes. You can still leave me a review. (test)". And one review of them,
  scored 8 to 10, the line of its market and side ("Patient and clear. Things finally clicked.
  (test)"), naming their listing, else the test person's own that the first message named: once
  their handshake holds, which may be later.
- Nothing else: no connection, no report, no other message, and only in conversations it started.

A test person whose stock runs short buys pieces from their Profiles folder, topped up first with
10 credits of the cast's own gift where its balance is too low. Its memory is `greeter.json` beside
the stock: each step is written there before it is sent, and sent so that sending it again adds
nothing, so a restart greets, answers and reviews nobody twice. `GREET=off` reads and logs what it
would do, and writes nothing. The log never holds the secret or a word a real person wrote.

It runs as a service of its own, from `test/cast/Dockerfile`, with `CAST_SECRET`, and a volume at
`/data` (`CAST_STATE`), without which it will not start: one that forgets would greet everyone again.
`test/greet.test.ts` plays it on loopback.

## Taking it down

Any of these:

- The index drops the line for the cast's face key from its list of verifiers: then no test person
  counts, and nothing they wrote shows.
- The wipe at the real launch.
- `./cast.sh close <id,id,…>` closes those people's folders, the Profiles folder last.

Stop the greeter before any of these: its test people would greet with folders that no longer count.
