# The cast

Made-up test people on the live host (https://host.forest.foundation), so the index
(https://index.forest.foundation) has something in every market until the real launch. Everything
Forest holds before the real launch is wiped then; the cast can be played again after a wipe.

## What it is

A recipe, not a list (`recipe.ts`). One number, the size, is how many of the 100 cities in
`cities.ts` it fills, spread across the world. For each city:

- one offer in each market that takes a place, and one request in language-exchange;
- two locals, each holding the asking side in every market that takes a place, posting a request
  in two of them and reviewing the city's offers.

Online, scaled by the size: 40 developers and 10 clients in software-development, 40 tutors and 10
students in tutoring. Clients and students post requests and review.

Reviews score mostly 7 to 10, some 4 to 6; about 1 offer in 5 gets none, and about 1 in 3 reviews a
local back. Offers in markets with a photo field carry one drawn photo that says "test". Size 100
is 1,400 people.

Each listing title and each review text ends " (test)": that is the only mark. Every listing is
checked against its shape before it is written.

Each person's seed comes from `CAST_SECRET` and their id (`hkdf(secret, "cast/person/<id>", 32)`),
and their face check is the real verifier's code run here, with its stand-ins for Didit
(`test/verifier.ts`), under that secret, signing as "Forest test people, not real". Whoever holds
the secret can make test people and credits: keep it out of the repo and the logs.

## Playing it

Node 24, `./standard.sh` and `npm ci` first. Then, with `CAST_SECRET` in the environment:

```
./cast.sh people 100       # face checks, gifts, profiles and listings
./cast.sh reviews 100      # the reviews, each handshake signed by hand
./cast.sh prove first 100  # proofs of the people who review: their reviews count
./cast.sh prove back 100   # proofs of the offers that review back
./cast.sh prove rest 100   # last, optional: proofs of everyone else
./cast.sh status           # the index: counted, listings, offers with a rating
```

Each step runs 6 workers, proofs 3 as they share the cores (`--workers n`), and skips what is already there: run it again to finish
what a stop left undone. Each person's stock is kept in `.cast/keepers/` (not committed); a
lost file loses only those pieces. The log is `.cast/log.txt`.

## Taking it down

Any of these:

- The index drops the line for the cast's face key from its list of verifiers: then no test person
  counts, and nothing they wrote shows.
- The wipe at the real launch.
- `./cast.sh close <id,id,…>` closes those people's folders, the Profiles folder last.
