// The browser's own bar in the page's colour: the device's mode decides the page's (look/tokens.css),
// and the page's address bar and status bar follow it as the mode changes.

export function followMode(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) return
  const paint = () => void (meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || meta.content)
  paint()
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', paint)
}
