// The notice's strip, on top of every screen, those outside the shell too, while the index sets one
// (flows/notice.ts). Its words are text, never markup. It does not close. Its height is told to the
// look as `--strip` on the page's root, so the screens that fill the window's height take it off
// theirs (look/strip.css): set through the style object, which the CSP's style-src lets through.

import { useLayoutEffect, useRef } from 'react'

import { useNotice } from './flows/notice.ts'

export function Strip() {
  const words = useNotice()
  const strip = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const root = document.documentElement.style
    const at = strip.current
    if (!at) return void root.removeProperty('--strip')
    const tell = () => root.setProperty('--strip', `${at.offsetHeight}px`)
    tell()
    const watch = new ResizeObserver(tell)
    watch.observe(at)
    return () => {
      watch.disconnect()
      root.removeProperty('--strip')
    }
  }, [words])
  return words ? (
    <p className="strip" ref={strip}>
      {words}
    </p>
  ) : null
}
