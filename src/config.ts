// Where this copy of the app is, the services it talks to (Didit's own page among them, which the
// checks frame), each AI app's own page for adding Forest, the pages About Forest opens in a new tab
// (its privacy, its terms and its source code), and who runs it, with an address to write to: the
// one place they are set. And whether credits can be bought here (`buyCredits`). A copy hosted elsewhere sets its own here, and in vercel.json's content security
// policy. The browser test builds the app with its own loopback copies, named in VITE_FOREST_CONFIG
// at build time.

/** The AI apps Connect your AI names, each with a button of its own. */
export const AI_APPS = ['ChatGPT', 'Claude'] as const
export type AiApp = (typeof AI_APPS)[number]

/** Who runs this copy, as About Forest says under its card: each line only when it is set. */
export type Company = { name?: string; registered?: string; number?: string; office?: string }

export type Config = {
  /** The app's own address: Share links here. */
  app: string
  /** The verifier, which checks a person and signs a stamp to their seed; its payment page is framed in the ID check's box. */
  verifier: string
  /** Didit, the verifier's check provider: the origin of the check's own page, which the box frames, and the only one its messages are taken from. */
  didit: string
  /** The host, which keeps every folder the app writes. */
  host: string
  /** The connector, over MCP, which an AI app acts through. */
  connector: string
  /** Each AI app's own page for adding Forest, where it has one: its button on Connect your AI opens it, in a new tab; without one, it opens Add manually. */
  addPages: Partial<Record<AiApp, string>>
  /** The index, which rates each profile: the app reads what it says of the person's own, and its two lists, which it proves its trust from (trust.ts). */
  index: string
  /**
   * What the app must know of the index that the index does not serve: how many days old a signing a
   * reports proof and a trust proof may name when it is not its list's newest (its
   * config/scoring.json's reportsProofDays and trustProofDays; test/trust.test.ts checks them against
   * services' file at SERVICES), and the seconds from the end of one of its passes to the start of the
   * next (its READ_SECONDS).
   */
  indexDays: { reports: number; trust: number }
  indexPass: number
  /** How long a proof made again in the background waits after the last profile entry this page wrote, in seconds, picked at random between these two, so a person's profile entries are never written in one burst (trust.ts). */
  renewWait: [number, number]
  /** The map's tiles, OpenFreeMap: its styles, light and dark, at /styles/positron and /styles/dark, on the place screen alone. */
  tiles: string
  /** The pages About Forest opens, each in a new tab: how this copy treats what people give it, its terms (`#credits` on them, what buying credits agrees to), and its source code. */
  privacy: string
  terms: string
  source: string
  /** Where to write: support, illegal content, a lost passkey. */
  contact: string
  /** Who runs this copy, under About Forest's card. */
  company: Company
  /** Whether Credits offers Buy more credits: off while paying by card isn't there yet, so Credits shows only the number and its line. */
  buyCredits: boolean
  /** Test seeds, by their Profiles folder's address: for AI testing and app reviewers. Their 24 words open them with no passkey, they skip Get verified and make profiles with no check, and nothing else changes: they post, message and spend credits like anyone (test-seed.ts). */
  testSeeds: string[]
}

const OURS: Config = {
  app: 'https://app.forest.foundation',
  verifier: 'https://verifier.forest.foundation',
  didit: 'https://verify.didit.me',
  host: 'https://host.forest.foundation',
  connector: 'https://mcp.forest.foundation',
  // No AI app has a page for adding Forest yet: each button opens Add manually until one is named here.
  addPages: {},
  index: 'https://index.forest.foundation',
  indexDays: { reports: 30, trust: 30 },
  indexPass: 30,
  renewWait: [30, 120],
  tiles: 'https://tiles.openfreemap.org',
  privacy: 'https://forest.foundation/privacy',
  terms: 'https://forest.foundation/terms',
  source: 'https://github.com/foundationforest/app',
  contact: 'support@forest.foundation',
  company: {
    name: 'Open Forest Foundation Community Interest Company',
    registered: 'Registered in England and Wales',
    number: 'no. 17604209',
    office: '128 City Road, London EC1V 2NX',
  },
  // Paying by card for credits doesn't exist yet.
  buyCredits: false,
  // One, for AI testing of the app and for Claude's and OpenAI's reviewers. Its words are given to
  // them, never kept in this repo.
  testSeeds: ['2KsR6wpfN78YfGgvdmt2C1Hxzquj3DQXwsjVn4o31TDY'],
}

const given = import.meta.env?.VITE_FOREST_CONFIG as string | undefined

export const config: Config = given ? { ...OURS, ...(JSON.parse(given) as Partial<Config>) } : OURS

/** The services a flow uses: the verifier and the one host everything is written to; and the test seeds, which make profiles with no check (none when not given). */
export type Services = Pick<Config, 'verifier' | 'host'> & Partial<Pick<Config, 'testSeeds'>>
