// The connector's answers: JSON, plain pages for a person's browser, and redirects. None caches, and
// none tells another page where it came from.

const PRIVATE = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' }

/** JSON, with any headers given. */
export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...PRIVATE, ...headers } })
}

const escaped = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** A plain page for the person's browser: a title and a line, and nothing it can run. */
export function page(status: number, title: string, line: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escaped(title)}</title></head><body><h1>${escaped(title)}</h1><p>${escaped(line)}</p></body></html>`
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'", ...PRIVATE },
  })
}

/** The browser sent on to `to`. */
export function redirect(to: string): Response {
  return new Response(null, { status: 302, headers: { location: to, ...PRIVATE } })
}
