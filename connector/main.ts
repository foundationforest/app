// The connector as a server: its settings from the environment (README.md, How we run it), one line
// when it starts, and nothing for a request. Every file it makes is its own user's alone. On SIGINT
// or SIGTERM it stops taking connections, finishes the requests it has, then closes the table.

import { serve } from './http.ts'
import { createConnector } from './server.ts'

process.umask(0o077)
const env = process.env
if (!env.DATA_DIR) throw new Error('DATA_DIR is needed: where the connector keeps its key and its table.')
if (!env.PUBLIC_URL) throw new Error('PUBLIC_URL is needed: the connector’s origin, as AI apps reach it.')

const connector = await createConnector({
  dataDir: env.DATA_DIR,
  publicUrl: env.PUBLIC_URL,
  ...(env.APP_URL && { appUrl: env.APP_URL }),
  ...(env.VERIFIER_URL && { verifierUrl: env.VERIFIER_URL }),
  ...(env.INDEX_URL && { indexUrl: env.INDEX_URL }),
  ...(env.MAX_WAITING !== undefined && { maxWaiting: Number(env.MAX_WAITING) }),
  ...(env.MAX_ROWS !== undefined && { maxRows: Number(env.MAX_ROWS) }),
})
const { server, address } = await serve(Number(env.PORT ?? 8080), env.BIND ?? '127.0.0.1', () => connector.origin, connector.handle)
console.log(`The connector for ${connector.origin} listens at ${address}${env.APP_URL ? '' : '; sign-ins wait for APP_URL'}.`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close()
    void connector.close()
  })
}
