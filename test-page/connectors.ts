// The connectors the connect page hands profiles' keys to: their origins. A request names where the
// keys go, and only its connector can check it, so anyone could make one naming their own server:
// the page goes on only for a connector listed here. vercel.json's connect-src names these same
// origins and no other (test/page.test.ts).

export const CONNECTORS: readonly string[] = ['https://mcp.forest.foundation']
