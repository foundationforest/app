// The proving files of the four circuits the app proves with, as the app serves them
// (build/proofs.ts): each under its SHA-256, from the standard's setup.json at STANDARD, which names
// each file's hash and size. Checking a proof needs none of them: the standard carries each
// circuit's checking key in its code.

import facts from '../../standard/proofs/facts/setup/setup.json'
import reports from '../../standard/proofs/reports/setup/setup.json'
import trust from '../../standard/proofs/trust/setup/setup.json'
import verification from '../../standard/proofs/verification/setup/setup.json'

export type ProofFile = { path: string; sha256: string; bytes: number }
export type Circuit = 'verification' | 'reports' | 'trust' | 'facts'

type Setup = { files: Record<string, { sha256: string; bytes: number }> }

const SETUPS: Record<Circuit, Setup> = { verification, reports, trust, facts }

const file = (circuit: Circuit, ending: 'wasm' | 'zkey'): ProofFile => {
  const { sha256, bytes } = SETUPS[circuit].files[`${circuit}.${ending}`]!
  return { path: `/proofs/${sha256}.${ending}`, sha256, bytes }
}

/** Each circuit's two files: its witness generator and its proving key. */
export const FILES: Record<Circuit, { wasm: ProofFile; zkey: ProofFile }> = {
  verification: { wasm: file('verification', 'wasm'), zkey: file('verification', 'zkey') },
  reports: { wasm: file('reports', 'wasm'), zkey: file('reports', 'zkey') },
  trust: { wasm: file('trust', 'wasm'), zkey: file('trust', 'zkey') },
  facts: { wasm: file('facts', 'wasm'), zkey: file('facts', 'zkey') },
}
