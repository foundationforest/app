// Where the proofs' setup files are served: the standards' own files at the commit in STANDARD,
// taken from standard/ (./standard.sh) into the build as they are. Vite names each by its contents
// and puts it under /setups/ (vite.config.ts), where vercel.json keeps it a year: a new setup comes
// under a new name, so a long cache never serves an old one. The proofs page fetches all four; the
// test page's verified profile, the verification setup alone, when it first makes a proof.

import factsWasm from '../standard/verifiers/proof/facts/setup/facts.wasm?url'
import factsZkey from '../standard/verifiers/proof/facts/setup/facts.zkey?url'
import verificationWasm from '../standard/verifiers/proof/verification/setup/verification.wasm?url'
import verificationZkey from '../standard/verifiers/proof/verification/setup/verification.zkey?url'
import reportsWasm from '../standard/indexes/proof/reports/setup/reports.wasm?url'
import reportsZkey from '../standard/indexes/proof/reports/setup/reports.zkey?url'
import trustWasm from '../standard/indexes/proof/trust/setup/trust.wasm?url'
import trustZkey from '../standard/indexes/proof/trust/setup/trust.zkey?url'
import type { SetupUrls } from '../inside/setups.ts'

/** The four setups, by the proof that uses them. */
export type Setups = Record<'verification' | 'facts' | 'reports' | 'trust', SetupUrls>

export const SETUPS: Setups = {
  verification: { wasm: verificationWasm, zkey: verificationZkey },
  facts: { wasm: factsWasm, zkey: factsZkey },
  reports: { wasm: reportsWasm, zkey: reportsZkey },
  trust: { wasm: trustWasm, zkey: trustZkey },
}
