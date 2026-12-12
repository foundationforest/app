# The connector

The MCP server through which an AI app, such as Claude or ChatGPT, acts in the profiles a person
shared with it. It runs as its own Node server, beside the app, and does everything it does in a
folder with the inside (`../inside/`) and the access key the person handed it. So far it signs AI
apps in, and has one tool, `list_my_profiles`. Every other tool comes later.

Nothing runs it yet: deploying waits for Carlos. The connect page lists
`https://mcp.forest.foundation`, the address the old connector had, as the one connector it hands
keys to.

## How it works

1. **The AI app asks.** An MCP request with no token, or one that opens no row, answers 401 with the
   challenge. The challenge names the resource's metadata, which names the connector as its own
   authorization server.
2. **The AI app starts the sign-in.** `GET /authorize` reads the AI app's client document through
   the guard and checks where the browser goes back to, an S256 code challenge and the resource.
   Then it sends the browser to the app's connect page (`APP_URL`) with a request it signed, good
   for 10 minutes. While the AI app or where it goes back to is not checked, it shows a plain page
   and sends the browser nowhere.
3. **The connect page asks the connector.** Anyone can make a link to the connect page, naming any
   server. So the page reads from the request only the connector it names, goes on only for a
   connector it lists, and asks that connector, `GET /request`, what the request holds. It shows
   the person only that answer: the AI app's name, the full origin the browser goes back to, and
   the date and time the request is good until. A request the connector did not sign, or one that
   made its connection already, shows nothing to connect. Once a passkey unlocks, the page lists
   the person's started profiles to tick, and their connections, each with an End.
4. **The app connects** (`connect` in `../inside/connections.ts`):
   - It refuses, before reading or writing anything: no profile, more than 32, a label twice, a
     connector it does not trust, and a request its connector does not answer for, asked again now.
   - For each ticked profile it reads the newest profile entry across every host the folder names,
     each having answered, and picks a key from it: its free spare, so nothing is written at that
     profile's hosts. Where the spare is handed out already, it lists the next one first, then
     hands that. A host that does not answer stops the connect, so a key ended there, or a closed
     folder's, is never handed out.
   - Every host the Profiles folder names must answer too, since one that did not could record a
     key handed out already. A host given that the folder no longer names need not.
   - It writes the connection into the person's Profiles folder, locked: the connector, the AI
     app's name, the row's id and secret, each profile's label, hosts and key id, and when.
   - Only then does any key leave the device. It locks the row with a key made from the row's
     secret (`../inside/handoff.ts`), padded to a multiple of 4,096 bytes, at most 32 KiB, and
     POSTs it to `/connect` with the request. The connector keeps one row for each request.
   - The connector answers where the browser goes: back to the AI app, with a code good for 60
     seconds, the AI app's state and `iss`. The app goes there only if it is the address the
     connector answered in step 3.
5. **The AI app gets its token.** `POST /token` checks the code, its client, where it went back to
   and the PKCE verifier, and gives the token once. A row no token was given for goes at the first
   sweep after its code's minute ends.
6. **Each MCP request opens its row.** The token carries the row's id and secret, locked with the
   connector's key. The connector opens the row for that request alone, with one MCP server made
   for it and gone with it. A call that finds that no key in its row counts any more, every host
   having answered, deletes the row and answers 401 with the challenge.
7. **The person ends it** (`endConnection`), on the connect page, on any device their passkey
   unlocks:
   - The app marks the record as ended, then tells the connector to delete the row, `POST /end`,
     showing it the row's secret.
   - Then it ends each key, one after another (`endHandedKey`, which lists the next spare), at the
     hosts the record holds.
   - It removes the record only once the connector said the row is gone and every key is ended.
     Until then the record stays, marked as ended, and End finishes it later.
   - A connector that does not answer stops no key from ending. With its keys ended, the AI app's
     next call that reads its profiles finds no key that counts, and the connector deletes the row
     itself. Either way the AI app's next call answers 401 with the challenge, so it asks the person
     to connect again.

**Nothing about a sign-in is stored but the row and its request's hash.** The request is signed,
the code and the token are locked, each by its own key made from the connector's key and its
address (`tokens.ts`), and each checks itself.

**Two AI apps on one profile hold two different keys:** the record says which handed keys are
taken, and a handed key that no record names, and that has not ended, is a spare. Ending one
connection ends its key alone.

## Its API

| Route | From | What it does |
|---|---|---|
| `GET /.well-known/oauth-protected-resource` | the AI app | RFC 9728: the connector is the resource, and its own authorization server |
| `GET /.well-known/oauth-authorization-server` | the AI app | RFC 8414: code with S256, no client secret, client documents, `iss` in every answer, no registration by request |
| `GET /authorize` | the browser, sent by the AI app | On to `APP_URL?request=…`; back to the AI app with an OAuth error; or a 400 page that sends the browser nowhere and says nothing of the network. 503 with no `APP_URL` |
| `GET /request?request=…` | the connect page | `{name, redirect, until}`. 400 `not_ours` or `expired`; 409 `used` |
| `POST /connect` | the connect page | `{request, row, secret, locked}` gives `{redirect}`. 400 `not_ours`, `expired` or `bad_row`; 409 `used` or `taken` |
| `GET /denied?request=…` | the browser, after No | Back to the AI app with `access_denied`, only for a request this connector signed and still good; otherwise a 400 page |
| `POST /token` | the AI app | A form: `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `code_verifier`, and `resource` if sent. Gives `{access_token, token_type: "Bearer"}`, or `invalid_grant` and the other OAuth errors |
| `POST /end` | the connect page | `{row, secret}` gives 200 `{ended: true}`; 404 `gone`; 403 `not_yours` |
| `POST /` | the AI app, with its token | MCP, the 2026-07-28 protocol and the older one with `initialize`. 401 with the challenge, `error="invalid_token"` where a token came but opens nothing |

- **Methods:** each route takes only its own; any other answers 405. `/connect` and `/end` take
  `application/json` only (415). The MCP address takes POST only: no listening streams, since no
  tool needs them yet.
- **Origins:** `/request`, `/connect` and `/end` refuse a browser's request from any origin but the
  app's (403), and answer the app's across origins, preflights included. The MCP address refuses a
  browser's origin other than its own or the app's (403). A request with no Origin is not a
  browser's, and goes on. The two metadata documents answer any origin.
- **A path that starts with two slashes** answers 400.

**Its one tool, `list_my_profiles`:** each shared profile's label and, read fresh from its hosts
through the guard, whether its folder is started and whether this connection's key still counts
there. `reached` is false where no host answered. The AI sees a profile by its label only: never a
folder id, a host or a key. It has a title and all four hints set: `readOnlyHint`,
`destructiveHint`, `idempotentHint` and `openWorldHint`.

What AI apps need, as read in December 2026: Claude's from its own documentation, ChatGPT's from
OpenAI's own plugin skill and from what others quote of its developer pages, which were out of
reach from where this was built, so check them before submitting. Both read a client document
(Claude's at `https://claude.ai/oauth/mcp-oauth-client-metadata`, ChatGPT's at
`https://chatgpt.com/oauth/client.json`) and the connector offers no registration by request, which
the 2026-07-28 specification deprecates. Claude Code goes back to loopback with any port. Claude
targets 2026-07-28 but some of its connections still start with `initialize`, so both are answered.
Two quirks:

- **Claude takes client documents only where `none` is listed beside them** as a token endpoint
  method, so it is.
- **ChatGPT goes back to its one stable address only where the server sends `iss`,** so every answer
  that goes back sends it (RFC 9207).

## Its settings

| Setting | | What it is |
|---|---|---|
| `DATA_DIR` | needed | Where it keeps its key and its table. Made, or set, its user's alone (0700) at every start |
| `PUBLIC_URL` | needed | Its origin, as AI apps reach it: https, no path, no user, no fragment. The resource, the issuer, and what its keys are made with |
| `APP_URL` | | The app's connect page, such as `https://app.forest.foundation/test/connect`: https, no user, no fragment. Without it, sign-ins wait (503) |
| `PORT` | 8080 | Where it listens |
| `BIND` | 127.0.0.1 | The address it listens on; 0.0.0.0 in the image |

http is taken in the two addresses only on loopback, and only with the loopback setting, which the
tests alone set; it is no environment variable.

In `DATA_DIR`, each made its user's alone before it is opened:

- `connector-key`: 32 random bytes, made at its first start. Keys made from it and the connector's
  address sign the requests and lock the codes and the tokens. It opens no row. A new key ends
  every token: each AI app gets 401 and asks the person to connect again, and the old rows go
  after 90 days unused.
- `connector.sqlite`: the table. A row for each connection: its id, the proof that ends it, what the
  app locked, and one time: until when it waits for its token, then only the day a call last used
  it. No time of making once a token is given, and no order (`WITHOUT ROWID`). Beside the rows, each
  request a row was made for, by its SHA-256, until the request's time ends. Deleted bytes are
  overwritten. The journal and sync settings are the host's store's: a rollback journal, full sync.

The table is swept every 5 seconds, on a timer, not on requests: a row past its code's minute with
no token, a row no call used for 90 days, and every request past its time.

## Its promises

- **The table alone opens nothing, and neither does the connector's key.** A row is locked with a
  key made from its secret, which only the AI app's token carries. The table keeps a proof made from
  the secret, so ending needs the secret and opens nothing.
- **It opens a row only while it answers a request carrying that row's token,** and keeps no key
  after it.
- **No secret is ever in an address in the clear.** The code and the token are locked; the row's
  secret goes in bodies. A request holds no secret, only the PKCE challenge and the AI app's state.
- **Nothing about a request is logged.** It logs one line when it starts.
- **The Profiles folder is never shared.** `connect` refuses the empty label.
- **No tool pays or moves credits.**
- **Every address someone else names goes through one guard** (`guard.ts`): a host in a row, an AI
  app's client document. https only. Public addresses only, each name looked up once and the
  connection made to the address checked. No redirects, no upgrade, no answer in a content coding.
  A size limit and a time limit: 64 KiB and 10 s for a client document; 4 MiB for a host's answer,
  and 20 s for a whole tool call, every host it reads and every retry in it. A client that drops
  ends its request's work. What it refuses is said without the network's detail.
- **Nothing it makes works at another address.** The connector's address is in the keys that sign
  and lock requests, codes and tokens, so a code or a token from one address is refused at another,
  even under the same key and table.

## Its limits

- **Whoever runs the connector sees each row's secret** when the app hands the row over, and in
  every token. The promises are about what it stores and logs: a connector changed to keep them
  could open its rows. Trusting the connector stays.
- **The app trusts what the connector answers for a request:** the AI app's name and where the
  browser goes back to. A connector the app lists could lie; one it does not list is never asked.
- **A token has no end.** It counts until the person ends the connection, or 90 days pass with no
  call. The MCP specification recommends short-lived tokens, renewed with refresh tokens that
  change at each use. Those need storing, which this first part avoids.
- **The AI app's name is what its own document says.** Anyone can name themselves Claude. The
  connect page shows the full origin the browser goes back to, and the person must read it.
- **A stranger can still grow the table.** With a client document of their own, anyone can run
  `/authorize`, `/connect` with a made-up row, then `/token`, as often as they like: there is no
  limit on how often anyone may call any route. Each row is at most 32 KiB. One with no token goes
  within its minute and one sweep; one given a token stays 90 days, and longer while it is called.
- **A connection the connector did not take stays listed,** marked by `NotConnected`, its keys
  counted as handed out: End ends them.
- **Two devices connecting at once could hand one key to two AI apps:** both read the records
  before either writes. Ending either ends the key for both.
- **The connector heals itself only on a call that reads every host of every profile,** and finds
  no key counting: a host that did not answer leaves the row, so a lagging copy never deletes a
  live one. A row whose `/end` did not answer, and that no AI app calls, waits for the person's End
  or for its 90 days.
- **No wiping of memory:** an opened row's keys stay in memory until the runtime reuses it.

### What a host can see

No delay is added for any of these.

- **The Profiles folder's host** sees a locked entry at `connection/<id>` written when a person
  connects, its id random and not the row's, padded to 4,096 bytes; then rewritten when ending
  begins, and deleted when it ends. So it sees when a person connected and ended an AI app.
- **The first AI app on a profile connects with no write at that profile's hosts:** its spare was
  listed when the folder started. A later one writes that profile's entry first, listing the next
  spare, one profile after another.
- **Ending ends each key one after another,** each a profile entry at that profile's hosts, so a
  host holding several of them sees writes close together, after the Profiles folder's.
- **Reads come close together** from the person's address, as the app connects, and from the
  connector's, as the AI app calls. A host holding several of a person's profiles can guess they
  are one person's.

## How we run it

Node 24, after `./standard.sh`, `./shapes.sh` and `npm ci` at the repo's root:

```
DATA_DIR=./data PUBLIC_URL=https://mcp.example APP_URL=https://app.example/test/connect npm run connector
```

Or its image, built from the repo's root (`Dockerfile`), on the mirrored Node image our services
use. It holds only what the connector runs: its own files, the inside, the host's client, the two
standard packages it imports, built, the shapes' package the inside checks message bodies by,
built, and the production dependencies. The build loads every file the connector imports, and the
inside's bodies, which the message tools will use, so one left out fails the build, not the
start. It runs as the node user,
its data in `/data` (0700). A platform that mounts the volume as root needs the volume given to the
node user, or the image run as root.

```
docker build -f connector/Dockerfile -t forest-connector .
docker run -p 8080:8080 -v forest-connector:/data -e PUBLIC_URL=https://mcp.example -e APP_URL=https://app.example/test/connect forest-connector
```

It speaks plain HTTP: whatever serves `PUBLIC_URL` ends TLS in front of it. On SIGINT or SIGTERM
it stops taking requests, finishes those it has, then closes the table. Its tests are the repo's:
`test/connector.test.ts` and `test/guard.test.ts` (the sign-in by hand and by the MCP SDK's own
client, with a stand-in AI app against the host on loopback; the table's file; the sweep; every
expiry; the guard), and the browser test's connect, end to end, with its preflights.
