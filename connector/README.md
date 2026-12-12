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
3. **The person picks profiles in the app.** The connect page shows the AI app's name, the host of
   its document, where the browser goes back to and the connector. It goes on only for a connector
   it lists. Once a passkey unlocks, it lists the person's started profiles to tick.
4. **The app connects** (`connect` in `../inside/connections.ts`):
   - It picks a key of each ticked profile: its free spare, so nothing is written at that profile's
     hosts. Where the spare is handed out already, it lists the next one first, one profile at a
     time, then hands that.
   - It writes the connection into the person's Profiles folder, locked: the connector, the AI
     app's name, the row's id and secret, each profile's label and key id, and when.
   - Only then does any key leave the device. It locks the row with a key made from the row's
     secret (`../inside/handoff.ts`) and POSTs it to `/connect` with the request. The connector
     checks the request and keeps the row as it came.
   - The connector answers where the browser goes: back to the AI app, with a code good for 60
     seconds, the AI app's state and `iss`.
5. **The AI app gets its token.** `POST /token` checks the code, the client, where it went back to
   and the PKCE verifier, and gives the token once. A row no token was given for goes after 10
   minutes.
6. **Each MCP request opens its row.** The token carries the row's id and secret, locked with the
   connector's key. The connector opens the row for that request alone, with one MCP server made
   for it and gone with it.
7. **The person ends it** (`endConnection`), from any of their devices:
   - The app tells the connector to delete the row, `POST /end`, showing it the row's secret.
   - Then it ends each key, one profile at a time (`endHandedKey`, which lists the next spare), and
     removes the record.
   - A connector that does not answer stops nothing: the keys end anyway, and the person is told.
     A key that does not end keeps the record, so ending can be tried again.
   - The AI app's next call answers 401 with the challenge, so it asks the person to connect again.

**Nothing about a sign-in is stored but the row.** The request is signed, the code and the token
are locked, each by its own key made from the connector's key (`tokens.ts`), and each checks
itself.

**Two AI apps on one profile hold two different keys:** the record says which handed keys are
taken, and a handed key that no record names, and that has not ended, is a spare. Ending one
connection ends its key alone.

## Its API

| Route | From | What it does |
|---|---|---|
| `GET /.well-known/oauth-protected-resource` | the AI app | RFC 9728: the connector is the resource, and its own authorization server |
| `GET /.well-known/oauth-authorization-server` | the AI app | RFC 8414: code with S256, no client secret, client documents, `iss` in every answer, no registration by request |
| `GET /authorize` | the browser, sent by the AI app | On to `APP_URL?request=…`; back to the AI app with an OAuth error; or a 400 page that sends the browser nowhere. 503 with no `APP_URL` |
| `POST /connect` | the connect page | `{request, row, secret, locked}` gives `{redirect}`. 400 `not_ours`, `expired` or `bad_row`; 409 `taken` |
| `GET /denied?request=…` | the browser, after No | Back to the AI app with `access_denied`, only for a request this connector signed |
| `POST /token` | the AI app | A form: `grant_type=authorization_code`, `code`, `redirect_uri`, `code_verifier`, and `client_id` and `resource` if sent. Gives `{access_token, token_type: "Bearer"}`, or `invalid_grant` and the other OAuth errors |
| `POST /end` | the app | `{row, secret}` gives 200 `{ended: true}`; 404 `gone`; 403 `not_yours` |
| `POST /` | the AI app, with its token | MCP, the 2026-07-28 protocol and the older one with `initialize`. 401 with the challenge, `error="invalid_token"` where a token came but opens nothing |

`/connect` and `/end` answer the app's own origin across origins, and no other. The two metadata
documents answer any origin.

**Its one tool, `list_my_profiles`:** each shared profile's label and, read fresh from its hosts
through the guard, whether its folder is started and whether this connection's key still counts
there. `reached` is false where no host answered. The AI sees a profile by its label only: never a
folder id, a host or a key.

## What AI apps need today

As read in December 2026, and what the connector does for each. Claude's from its own
documentation. ChatGPT's from OpenAI's own plugin skill and from what others quote of its developer
pages, which were out of reach from where this was built: check them before submitting.

- **Client documents, not registration by request.** Both read a client document: Claude's at
  `https://claude.ai/oauth/mcp-oauth-client-metadata`, ChatGPT's at
  `https://chatgpt.com/oauth/client.json`. The MCP specification of 2026-07-28 deprecates
  registration by request, so the connector offers none.
- **Claude takes client documents only where both are listed:** `client_id_metadata_document_supported`
  true and `none` among the token endpoint's methods. Otherwise it registers by request, which
  would fail here.
- **ChatGPT goes back to one stable address,** `https://chatgpt.com/connector_platform_oauth_redirect`,
  only where the server says `authorization_response_iss_parameter_supported` and sends `iss`. So
  every answer that goes back sends it (RFC 9207).
- **Claude Code goes back to loopback** with any port (`http://localhost/callback`,
  `http://127.0.0.1/callback`), so the port is the one thing that may differ there (RFC 8252).
- **Tools:** each has a title and all three hints, `readOnlyHint`, `destructiveHint` and
  `openWorldHint`, set explicitly. ChatGPT's submission asks for all three; Claude's directory asks
  for a title and the hints that apply.
- **Instructions:** what matters is in their first 512 characters, where ChatGPT reads them. Claude's
  documentation names no limit.
- **Both protocols:** Claude targets 2026-07-28, but some of its connections still start with
  `initialize`, so both are answered.

## Its settings

| Setting | | What it is |
|---|---|---|
| `DATA_DIR` | needed | Where it keeps its key and its table |
| `PUBLIC_URL` | needed | Its origin, as AI apps reach it, https: the resource, the issuer and every token's audience |
| `APP_URL` | | The app's connect page, such as `https://app.forest.foundation/test/connect`. Without it, sign-ins wait (503) |
| `PORT` | 8080 | Where it listens |
| `BIND` | 127.0.0.1 | The address it listens on; 0.0.0.0 in the image |

In `DATA_DIR`, each readable by the connector's user alone:

- `connector-key`: 32 random bytes, made at its first start. It signs the requests and locks the
  codes and the tokens. It opens no row. A new key ends every token: each AI app gets 401 and asks
  the person to connect again, and the old rows stay until the person ends their connections.
- `connector.sqlite`: the table, one row a connection: its id, when it came, whether its token was
  given, the proof that ends it and what the app locked. Deleted bytes are overwritten.

## Its promises

- **The table alone opens nothing, and neither does the connector's key.** A row is locked with a
  key made from its secret, which only the AI app's token carries. The table keeps a proof made from
  the secret, so ending needs the secret and opens nothing.
- **It opens a row only while it answers a request carrying that row's token,** and keeps no key
  after it.
- **No secret is ever in an address in the clear.** The code and the token are locked; the row's
  secret goes in bodies.
- **Nothing about a request is logged.** It logs one line when it starts.
- **The Profiles folder is never shared.** `connect` refuses the empty label.
- **No tool pays or moves credits.**
- **Every address someone else names goes through one guard** (`guard.ts`): a host in a row, an AI
  app's client document. https only. Public addresses only, each name looked up once and the
  connection made to the address checked. No redirects. A size limit and a time limit: 64 KiB and
  10 s for a client document, 4 MiB and 10 s for a host's answer.
- **A token is good at one connector:** its audience is the connector's own origin, and a token
  made for another address answers 401 there, even under the same key.

## Its limits

- **Whoever runs the connector sees each row's secret** when the app hands the row over, and in
  every token. The promises are about what it stores and logs: a connector changed to keep them
  could open its rows. Trusting the connector stays.
- **A token has no end.** It counts until the person ends the connection. The MCP specification
  recommends short-lived tokens, renewed with refresh tokens that change at each use. Those need
  storing, which this first part avoids. A token taken from an AI app works until the person ends
  the connection.
- **The AI app's name is what its own document says.** Anyone can name themselves Claude. The
  connect page shows the document's host and where the browser goes back to, and the person must
  read them.
- **The app cannot check a request; only the connector can.** A request someone made up, naming a
  connector the page lists, fails at that connector, but only after the app wrote the record and
  perhaps listed a spare. The connection is then listed, its keys never given: end it. Asking the
  connector to check the request before writing anything would stop this, at one more request.
- **A connection the connector did not take stays listed,** with its keys counted as handed out:
  `NotConnected`. There is no screen to end it yet.
- **Two devices connecting at once could hand one key to two AI apps:** both read the records
  before either writes. Ending either ends the key for both.
- **A second AI app on one profile writes at that profile's hosts as it connects:** the next spare
  is listed first. Only the first, with the spare listed when the folder started, writes nothing.
- **A row whose `/end` did not answer stays at the connector.** Its keys are ended at the hosts, so
  it acts nowhere, but whoever holds its token can still read its labels.
- **No wiping of memory:** an opened row's keys stay in memory until the runtime reuses it.
- **No limit on how often anyone may call it,** at any route.

## How we run it

Node 24, after `./standard.sh` and `npm ci` at the repo's root:

```
DATA_DIR=./data PUBLIC_URL=https://mcp.example APP_URL=https://app.example/test/connect npm run connector
```

Or its image, built from the repo's root (`Dockerfile`): the standards at `STANDARD`, the production
dependencies, run as the node user, its data in `/data`.

```
docker build -f connector/Dockerfile -t forest-connector .
docker run -p 8080:8080 -v forest-connector:/data -e PUBLIC_URL=https://mcp.example -e APP_URL=https://app.example/test/connect forest-connector
```

It speaks plain HTTP: whatever serves `PUBLIC_URL` ends TLS in front of it. Its tests are the
repo's (`test/connector.test.ts`, `test/guard.test.ts`): the whole sign-in with a stand-in AI app
against the host on loopback, the table's file, the guard, and every expiry.
