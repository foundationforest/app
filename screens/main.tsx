// The app's start: Figtree, the look, and the screens, drawn into the page's one root under the
// notice's strip.

import '@fontsource-variable/figtree'
import './look/tokens.css'
import './look/base.css'
import './look/pieces.css'
import './look/connect.css'
import './look/profile.css'
import './look/talk.css'
import './look/old.css'
import './look/strip.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App.tsx'
import { followMode } from './mode.ts'
import { Strip } from './strip.tsx'

followMode()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Strip />
    <App />
  </StrictMode>,
)
