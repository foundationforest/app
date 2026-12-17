// A first profile, made from an AI app's sign-in (Connect.tsx) by a person who has none: the markets
// as New profile shows them, each opening its roles, where Start starts one. Once one is started, the
// sign-in comes back by itself with it ticked; the back arrow goes back to it with none. The address
// never changes here, so the sign-in's request is still in it.

import { useState } from 'react'

import { colourOf } from '../colours.ts'
import { type Market, pickable } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { useSession } from '../session.ts'
import { Back } from '../ui.tsx'
import { RoleSheet } from './NewProfile.tsx'

export function FirstProfile({ onBack, onStarted }: { onBack: () => void; onStarted: (label: string) => void }) {
  const { profiles } = useSession()
  const [open, setOpen] = useState<Market | null>(null)
  return (
    <main className="screen">
      <div className="title-row">
        <Back to={onBack} />
        <h1>New profile</h1>
      </div>
      <div className="markets plain">
        {pickable.map((m) => (
          <button key={m.name} type="button" className={`market deep ${colourOf(m.name)}`} onClick={() => setOpen(m)}>
            <span>
              <Icon name={m.icon} size={28} weight="fill" />
            </span>
            <strong>{m.words}</strong>
          </button>
        ))}
      </div>
      {open && <RoleSheet market={open} mine={new Set(profiles ?? [])} onClose={() => setOpen(null)} onStarted={onStarted} />}
    </main>
  )
}
