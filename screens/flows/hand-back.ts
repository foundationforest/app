// The AI app's code handed back once it is connected (Connect.tsx): the AI app's own address, with
// its code, opened in a new tab, and this tab home, so it never stays on the AI app's page with
// nothing in it. The AI app finishes its sign-in at that address, a plain GET to its own site, in
// whichever tab opens it: the app's page already cuts any link to the window that opened it
// (`Cross-Origin-Opener-Policy: same-origin`, vercel.json), so a new tab is no different. Where the
// browser opens no new tab (a pop-up blocker, or no press just before, as for the return by itself
// after a while), the address opens in this tab instead, as before.

/** What handing back takes: open a new tab (null where the browser opened none), go in this tab, and go home here. */
export type Handing = { open: (url: string) => unknown; assign: (url: string) => void; home: () => void }

/** `back` opened in a new tab and this tab home; in this tab where no new tab opened. Says which. */
export function handBack(back: string, { open, assign, home }: Handing): 'new tab' | 'here' {
  let opened: unknown = null
  try {
    opened = open(back)
  } catch {
    opened = null
  }
  if (!opened) {
    assign(back)
    return 'here'
  }
  home()
  return 'new tab'
}
