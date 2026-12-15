// The person's choice of how the app looks, kept on this device: Night, Paper, or the device's own
// light or dark. It is the device's, not the person's: no seed locks it, so it is there before any
// passkey is asked, and it says nothing of who they are. See README.md, What a device keeps.

/** The three ways the app can look: Night, Paper, or as the device is set. */
export const APPEARANCES = ['night', 'paper', 'device'] as const
export type Appearance = (typeof APPEARANCES)[number]

/** Where the choice is kept, a name of the app's own in the device's storage. The device's own way keeps nothing. */
export const APPEARANCE_AT = 'forest-app/appearance'

/** What keeps the choice: the browser's localStorage, or anything with its three calls. */
export type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const isAppearance = (v: unknown): v is Appearance => APPEARANCES.includes(v as Appearance)

/** The choice kept on this device; the device's own where none is kept, where what is kept is no choice, or where storage can't be read. */
export function readAppearance(shelf: Shelf | undefined = globalThis.localStorage): Appearance {
  try {
    const kept = shelf?.getItem(APPEARANCE_AT)
    return isAppearance(kept) ? kept : 'device'
  } catch {
    return 'device'
  }
}

/** `choice` kept on this device; the device's own removes what was kept. Throws where storage refuses, so the screen can say it will not stay. */
export function keepAppearance(choice: Appearance, shelf: Shelf | undefined = globalThis.localStorage): void {
  if (!isAppearance(choice)) throw new Error(`No such appearance: ${String(choice)}.`)
  if (!shelf) throw new Error('This browser keeps nothing on the device.')
  if (choice === 'device') shelf.removeItem(APPEARANCE_AT)
  else shelf.setItem(APPEARANCE_AT, choice)
}
