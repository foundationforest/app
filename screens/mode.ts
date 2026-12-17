// The page's mode and the browser's own bar in its colour. The appearance kept on this device
// (inside/appearance.ts) sets the page's mode, Night or Paper, or leaves it to the device's own
// setting (look/tokens.css). test-page/public/appearance.js sets it before the page's first paint, so
// a kept choice never flashes the other mode; this keeps it after, and the address bar and status bar
// follow the page's colour as the mode changes.

import { type Appearance, keepAppearance, readAppearance } from '../inside/index.ts'

const paint = () => {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || meta.content
}

/** `choice` on the page: Night or Paper as its mode, or none for the device's own. */
function show(choice: Appearance): void {
  const root = document.documentElement
  if (choice === 'device') delete root.dataset.mode
  else root.dataset.mode = choice
  paint()
}

export function followMode(): void {
  show(readAppearance())
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', paint)
}

/** `choice` kept on this device and shown at once. Shown even where the device keeps nothing: it then lasts until the page closes. */
export function pickAppearance(choice: Appearance): void {
  try {
    keepAppearance(choice)
  } finally {
    show(choice)
  }
}
