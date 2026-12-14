// Which screen shows, from the address and where the person stands. An AI app's sign-in (?request=)
// shows Connect wherever it lands. With no passkey in use, Start. Back at the root from a check's or
// a payment's page, the check's own screen, once. In setup, the step it is at: Get
// verified (and the ID check), then the first profiles, then Connect your AI; after that, every
// screen by its path.

import { useEffect, useState } from 'react'

import { resumeAt } from './flows/checks.ts'
import { openWhenHeld } from './flows/opening.ts'
import { Connect } from './pages/Connect.tsx'
import { ConnectAi } from './pages/ConnectAi.tsx'
import { Emails } from './pages/Emails.tsx'
import { Home } from './pages/Home.tsx'
import { IdCheck } from './pages/IdCheck.tsx'
import { Messages, Thread } from './pages/Messages.tsx'
import { NewProfile } from './pages/NewProfile.tsx'
import { Post } from './pages/Post.tsx'
import { Profile } from './pages/Profile.tsx'
import { Start } from './pages/Start.tsx'
import { Verify } from './pages/Verify.tsx'
import { Passkeys, You } from './pages/You.tsx'
import { go, usePath, useQuery } from './router.ts'
import { useSession } from './session.ts'

/** Where setup sends a person who is not at its step. */
const SETUP_AT = { verify: '/verify', profiles: '/start/profiles', ai: '/start/ai' } as const

export function App() {
  const path = usePath()
  const request = useQuery('request')
  const { passkey, setup } = useSession()

  // Once the seed is held, what the app does by itself: credits settled, waiting listings sent, a shared profile topped up.
  useEffect(() => openWhenHeld(), [])

  // Every check and payment sends the person back to the root: a check under way takes them to its screen, once a page load.
  const [resume] = useState(() => (!request && path === '/' ? resumeAt() : null))
  useEffect(() => {
    if (resume) go(resume, true)
  }, [resume])

  const resuming = resume !== null && path === '/'
  const stray = !resuming && !request && passkey && setup !== 'done' && !(setup === 'verify' ? path.startsWith('/verify') : path === SETUP_AT[setup])
  useEffect(() => {
    if (stray) go(SETUP_AT[setup as keyof typeof SETUP_AT], true)
  }, [stray, setup])

  if (request) return <Connect request={request} />
  if (!passkey) return <Start />
  if (stray || resuming) return null

  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  switch (parts[0]) {
    case undefined:
      return <Home />
    case 'verify':
      return parts[1] === 'id' ? <IdCheck /> : <Verify />
    case 'start':
      return parts[1] === 'ai' ? <ConnectAi setup /> : <NewProfile setup />
    case 'new':
      return <NewProfile setup={false} />
    case 'p':
      return parts[2] === 'post' ? <Post label={parts[1]!} /> : <Profile label={parts[1]!} />
    case 'ai':
      return <ConnectAi setup={false} />
    case 'messages':
      return parts[1] && parts[2] ? <Thread label={parts[1]} knock={parts[2]} /> : <Messages />
    case 'you':
      return parts[1] === 'passkeys' ? <Passkeys /> : parts[1] === 'emails' ? <Emails /> : <You />
    default:
      return <Home />
  }
}
