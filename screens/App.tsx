// Which screen shows, from the address and where the person stands. An AI app's sign-in (?request=)
// shows Connect wherever it lands. With no passkey in use, Start. Back at the root from a check's or
// a payment's page, Get verified, once, which waits there for the check's answer. In setup, the step
// it is at: Get verified, then the first profiles, then Connect your AI; after that, every screen by
// its path. Get verified and setup stand alone; every other screen is in the shell, with the rail on
// a laptop and, on the places, the three tabs on a phone.

import { useEffect, useState } from 'react'

import { markBack, resumeAt } from './flows/checks.ts'
import { openWhenHeld } from './flows/opening.ts'
import { countWhenHeld } from './flows/unread.ts'
import { shows } from './hidden.ts'
import { About } from './pages/About.tsx'
import { Connect } from './pages/Connect.tsx'
import { ConnectSteps } from './pages/ConnectAi.tsx'
import { Emails } from './pages/Emails.tsx'
import { Home } from './pages/Home.tsx'
import { NewProfile } from './pages/NewProfile.tsx'
import { Post } from './pages/profile/Post.tsx'
import { Profile } from './pages/profile/Profile.tsx'
import { Reviews } from './pages/profile/Reviews.tsx'
import { Start } from './pages/Start.tsx'
import { ReportPage, ReviewPage } from './pages/talk/Feedback.tsx'
import { Messages } from './pages/talk/Messages.tsx'
import { Person } from './pages/talk/Person.tsx'
import { Thread } from './pages/talk/Thread.tsx'
import { Verify } from './pages/verify/Verify.tsx'
import { Passkeys } from './pages/Passkeys.tsx'
import { You } from './pages/You.tsx'
import { YourAi } from './pages/YourAi.tsx'
import { go, usePath, useQuery } from './router.ts'
import { useHeld, useSession } from './session.ts'
import { Shell } from './shell.tsx'
import { useWide } from './wide.ts'

/** Where setup sends a person who is not at its step, and the paths that step covers. */
const SETUP_AT = { verify: '/verify', profiles: '/start/profiles', ai: '/start/ai' } as const

export function App() {
  const path = usePath()
  const request = useQuery('request')
  const { passkey, setup } = useSession()

  // Once the seed is held, what the app does by itself: credits settled, waiting listings sent, a shared profile topped up.
  useEffect(() => openWhenHeld(), [])
  // How many conversations have news not opened here, for the tab and Home's cards.
  useEffect(() => countWhenHeld(), [])

  // Every check and payment sends the person back to the root: a check under way takes them to Get verified, once a page load.
  const [resume] = useState(() => (!request && path === '/' ? resumeAt() : null))
  useEffect(() => {
    if (!resume) return
    markBack(true)
    go(resume, true)
  }, [resume])

  const resuming = resume !== null && path === '/'
  const stray = !resuming && !request && passkey && setup !== 'done' && !path.startsWith(SETUP_AT[setup])
  useEffect(() => {
    if (stray) go(SETUP_AT[setup as keyof typeof SETUP_AT], true)
  }, [stray, setup])

  if (request) return <Connect request={request} />
  if (!passkey) return <Start />
  if (stray || resuming) return null

  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  switch (parts[0]) {
    case 'verify':
      return <Verify />
    case 'start':
      if (parts[1] === 'ai') return parts[2] ? <ConnectSteps app={parts[2]} setup /> : <YourAi setup />
      return <NewProfile setup />
  }
  return (
    <Shell tabs={tabbed(parts)}>
      <Page parts={parts} />
    </Shell>
  )
}

/** Whether a screen is one of the places, with the tabs under it on a phone. */
const tabbed = (parts: string[]) => parts[0] === undefined || parts[0] === 'you' || parts[0] === 'ai' || (parts[0] === 'messages' && !parts[2])

/** The screen in the shell, by its path. On a laptop a conversation opens beside the list of them. */
function Page({ parts }: { parts: string[] }) {
  const wide = useWide()
  const held = useHeld()
  const [first, label = '', knock = '', sub] = parts
  switch (first) {
    case 'new':
      return <NewProfile setup={false} />
    case 'p':
      if (parts[2] === 'post') return <Post key="new" label={label} id={null} />
      if (parts[2] === 'edit' && parts[3]) return <Post key={parts[3]} label={label} id={parts[3]} />
      if (parts[2] === 'reviews') return <Reviews label={label} />
      return <Profile label={label} />
    case 'ai':
      // Where Connect your AI was before it joined Your AI: an old link lands there.
      return label ? <ConnectSteps app={label} setup={false} /> : <YourAi setup={false} />
    case 'messages':
      // Not held, on a laptop, Messages alone: one lock's cue, never two side by side.
      if (wide && !held && !sub) return <Messages />
      // None is opened by itself on a laptop: opening one would take its news off before it is chosen.
      if (!label || !knock)
        return wide ? (
          <div className="talk-split">
            <Messages />
            <p className="talk-none mute">Open a conversation to read it here.</p>
          </div>
        ) : (
          <Messages />
        )
      if (sub === 'person') return <Person label={label} knock={knock} />
      if (sub === 'review') return <ReviewPage label={label} knock={knock} />
      // Where the screens show no reports (hidden.ts), the report's address opens the review.
      if (sub === 'report') return shows('reports') ? <ReportPage label={label} knock={knock} /> : <ReviewPage label={label} knock={knock} />
      if (!wide) return <Thread key={knock} label={label} knock={knock} />
      return (
        <div className="talk-split">
          <Messages current={knock} />
          <Thread key={knock} label={label} knock={knock} />
        </div>
      )
    case 'you':
      if (label === 'ai') return knock ? <ConnectSteps app={knock} setup={false} /> : <YourAi setup={false} />
      return label === 'passkeys' ? <Passkeys /> : label === 'email' ? <Emails /> : label === 'about' ? <About /> : <You />
    default:
      return <Home />
  }
}
