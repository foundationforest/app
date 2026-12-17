This repo is `app`: the Forest app, a web app at https://app.forest.foundation, with its connector,
being rebuilt as one product on the new standards (github.com/foundationforest/standards, at the
commit in `STANDARD`) and the shapes' format of a message's body (github.com/foundationforest/shapes,
at the commit in `SHAPES`), both fetched by `./standard.sh`. For now the address serves a test page.

## Before any task

Read `README.md` (the map) and `inside/README.md` (the manual), then the standards at the commit in `STANDARD`: `README.md`, `keys/README.md` and
`hosts/README.md` whole, and of `conversations/README.md` only "What it is". For a task on message
bodies, the shapes at the commit in `SHAPES`: of `format/README.md`, "Messages".

## How to work

- One session at a time. Plan mode first: read, post the plan, wait. Then one pull request; never
  push to `main`.
- A pull request's title says what changed, in plain words, readable on its own; each lands as one
  commit under its title.
- The standards' packages do the protocol, used as they are; the app adds the screens, the flows
  between them and what the device keeps.
- Change nothing in another repo or on any service. When something there blocks you, stop and say
  what.
- Small modules, one job each.
- Keep the READMEs true: the repo's, a map of its folders, and one in each folder (`inside/`,
  `screens/`, `test-page/`, `connector/`), each fact in the folder whose code it is about. Each pull
  request lists the README lines not yet true.
- What the test network does differently from the real launch is said once, in the front page's
  list, On the test network (`foundationforest/.github`, `profile/README.md`), with what replaces it;
  the list comes off at the real launch. Limits holds only what stays true at the real launch, and
  the repo README's In short points to the list. A README may still describe test-only code (the
  hidden list, the test people's key): it leaves with its code.
- Tests, after `./standard.sh`, `./services.sh` and `npm ci`, on Node 24: `npm run check`, `npm test` and `npm run
  test:browser`. CI runs them (`.github/workflows/checks.yml`); a skipped test fails.
- The app's design lives in Forest's design system in Claude, outside this repo; each task brings
  the part it needs.
- The old app, for the screens work: commit b8a018307287970b32e8725de5e735e0330a3379, the last one
  before the rebuild. The Forest mark is `src/mark.tsx` at that commit: take it from there, never
  redraw it.

## Words

- Use: seed, label, main key, folder id, access key, folder key, knock key, right, note, start time,
  profile id, entry, folder, Profiles folder, host, credits, piece, market (the word people see),
  shape (the format, and its repo).
- Never: category, stamp, wallet, inbox, tap, badge, address for a profile, account. "Tap" only as
  the gesture: "Tap again to make a new Forest passkey".
- No em-dashes.
- A profile is never created or deleted: its folder is started, closed and started again.
- A string baked into a recipe keeps its bytes even when its words grow old (the passkey's salt,
  `forest-seed-v1`): rename the code around it, never the string, and say why beside it.
