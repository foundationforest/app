// The sheets a thread's + opens: what can go in a message besides words (Shake hands, Photo, which is
// not built yet, and Proof); the handshake, asked once more, as it can't be undone; and the facts of
// the person's ID check to show, each ticked by the person, none ticked to start.

import { useEffect, useState } from 'react'

import { type ShownFact, factLabel, factValue, factsToShow } from '../../flows/facts.ts'
import { Icon } from '../../icons.tsx'
import { withSeed } from '../../session.ts'
import { Act, Note, Sheet, useAction } from '../../ui.tsx'

export type Opened = 'plus' | 'hands' | 'proof' | null

/** One row of the + sheet: its tile, its words, and where it leads; a row not live is dimmed and says why. */
function Row({ icon, title, sub, onPick, soon = false }: { icon: string; title: string; sub?: string; onPick?: () => void; soon?: boolean }) {
  const words = (
    <>
      <span className="row-tile">
        <Icon name={icon} size={24} />
      </span>
      <span className="two">
        <strong>{title}</strong>
        {sub && <span className="mute">{sub}</span>}
      </span>
    </>
  )
  if (!onPick)
    return (
      <li className="sheet-row off">
        {words}
        {soon && <span className="soon">Soon</span>}
      </li>
    )
  return (
    <li>
      <button type="button" className="sheet-row" onClick={onPick}>
        {words}
        <Icon name="caret-right" size={15} />
      </button>
    </li>
  )
}

export function PlusSheet({ gave, hasId, onPick, onClose }: { gave: boolean; hasId: boolean; onPick: (s: 'hands' | 'proof') => void; onClose: () => void }) {
  return (
    <Sheet label="Add to the conversation" onClose={onClose}>
      <ul className="sheet-rows">
        {gave ? <Row icon="handshake" title="Shake hands" sub="You shook hands" /> : <Row icon="handshake" title="Shake hands" sub="So they can review you" onPick={() => onPick('hands')} />}
        <Row icon="image" title="Photo" soon />
        {hasId ? <Row icon="shield-check" title="Proof" sub="A fact from your ID check" onPick={() => onPick('proof')} /> : <Row icon="shield-check" title="Proof" sub="After an ID check" />}
      </ul>
    </Sheet>
  )
}

export function HandsSheet({ name, onShake, onClose }: { name: string; onShake: () => Promise<void>; onClose: () => void }) {
  const shake = useAction(onShake)
  return (
    <Sheet label={`Shake hands with ${name}?`} onClose={onClose}>
      <div className="sheet-ask">
        <span className="ask-tile">
          <Icon name="handshake" size={28} />
        </span>
        <h2>Shake hands with {name}?</h2>
        <p className="mute">They can then review you. A handshake can't be undone.</p>
      </div>
      <Note text={shake.note} />
      <Act busy={shake.busy} onClick={() => shake.run()}>
        Shake hands
      </Act>
    </Sheet>
  )
}

/** The facts this device read once, for this page load. */
let facts: Promise<{ key: string; facts: ShownFact[] } | null> | null = null

export function ProofSheet({ name, onSend, onClose }: { name: string; onSend: (key: string, show: ShownFact[]) => Promise<void>; onClose: () => void }) {
  const [offered, setOffered] = useState<{ key: string; facts: ShownFact[] } | null | undefined>(undefined)
  const [ticked, setTicked] = useState<string[]>([])
  const read = useAction(async () => {
    facts ??= withSeed(factsToShow)
    facts.catch(() => (facts = null))
    setOffered(await facts)
  })
  useEffect(() => void read.run(), [])
  const send = useAction(async () => {
    if (!offered) return
    await onSend(
      offered.key,
      offered.facts.filter((f) => ticked.includes(f.name)),
    )
  })

  return (
    <Sheet label="Show a fact from your ID" onClose={onClose}>
      <div className="sheet-title stack">
        <h2>Show a fact from your ID</h2>
        <p className="mute">{name} sees only what you tick.</p>
      </div>
      {offered === undefined ? (
        <Note text={read.note} />
      ) : offered === null ? (
        <p className="mute">Your ID check holds none of these facts.</p>
      ) : (
        <ul className="fact-picks">
          {offered.facts.map((f) => (
            <li key={f.name}>
              <label className="fact-pick">
                <span className="two">
                  <strong>{factValue(f)}</strong>
                  <span className="mute">{factLabel(f.name)}</span>
                </span>
                <input
                  type="checkbox"
                  className="box"
                  checked={ticked.includes(f.name)}
                  disabled={send.busy}
                  onChange={(e) => setTicked((t) => (e.target.checked ? [...t, f.name] : t.filter((x) => x !== f.name)))}
                />
              </label>
            </li>
          ))}
        </ul>
      )}
      <Note text={send.note} />
      {send.busy && (
        <p className="mute small" role="status">
          Making the proof. This can take a little while.
        </p>
      )}
      <Act busy={send.busy} disabled={!offered || ticked.length === 0} onClick={() => send.run()}>
        Send proof
      </Act>
    </Sheet>
  )
}
