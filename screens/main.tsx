// The app's start: Figtree, the look, and the screens, drawn into the page's one root.

import '@fontsource-variable/figtree'
import './theme.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
