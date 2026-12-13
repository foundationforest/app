// Getting in, for the test page and the connect page, in the words the real Start will use: the
// passkey in use, its seed held (inside/hold.ts), and the buttons. "I already use Forest" asks for the
// passkeys this device used, or opens the browser's own window for any Forest passkey, backups
// included, when it knows none or when the ones it knows did not answer the tap before. "I'm new
// here", on the test page alone, makes one. One line under them says where the person stands after
// every try, from any button: no passkey in use yet and what to tap, the passkey in use, or why the
// last try failed, in a sentence a person acts on, and which passkey is still in use. A second line
// gives the inside's error name and code.

import { BackupNotFound, BackupRemoved, CannotReach, InAppBrowser, type Known, MadeBeforeRebuild, MadeNotOpened, NoAnswer, NoKind, NoPrf, OldBrowser, type Passkey, SameManager, ask, browserRefusal, createHold, make, passkeyName, unlock } from '../inside/index.ts'
import { HOSTS } from './hosts.ts'
import { forget, known, remember } from './known.ts'
import { $, Plain, type Steps, button, errorName } from './steps.ts'

const USE = 'I already use Forest'
const NEW = "I'm new here"

/** What was tried: the passkeys this device knows, any Forest passkey, making one, or an action asking again for the passkey it uses. */
type Try = 'known' | 'any' | 'make' | 'again'

type Said = { line: string; detail?: string }

export type GettingIn = {
  /** The passkey in use, if any. */
  current(): Known | null
  /** `action` with the seed of passkey `k`, the one in use unless told: held, or asked again; a failed ask is said plainly. */
  withSeed<T>(action: (seed: Uint8Array) => Promise<T>, k?: Known | null): Promise<T>
}

/**
 * The buttons to get in, and the lines under them. `makes`: the page has I'm new here. `inUse`: the
 * passkey in use as the page opens. `unlocked` runs once a passkey that answered is unlocked.
 */
export function gettingIn({ makes, inUse = null, unlocked }: { makes: boolean; inUse?: Known | null; unlocked?: (steps: Steps) => void | Promise<void> }): GettingIn {
  const hold = createHold()
  let passkey = inUse
  /** Whether the passkeys this device knows did not answer: the next tap asks for any. */
  let anyNext = false

  const ifNone = makes ? `tap ${NEW}` : 'make one on the test page first'
  const none = `No passkey in use yet. Tap ${USE} if you have a Forest passkey. If not, ${ifNone}.`
  const whose = (k: Known) => `${k.kind === 'main' ? 'Your main passkey' : 'A backup passkey'} (${k.id.slice(0, 8)}…)`
  const standing = () => (passkey ? `${whose(passkey)} is in use.` : none)

  function sentence(err: unknown, tried: Try): string | null {
    if (err instanceof NoAnswer) {
      if (tried === 'known') return `Your passkey did not answer. Tap ${USE} again to pick any Forest passkey, backups included.`
      if (tried === 'make') return `Nothing happened: the window closed and no passkey was made. Tap ${NEW} to try again.`
      if (tried === 'again') return 'Nothing happened: your passkey did not answer. Tap that button again to try again.'
      return `Nothing happened: the window closed with no passkey. Try again. If you have no Forest passkey yet, ${ifNone}.`
    }
    if (err instanceof MadeBeforeRebuild) {
      const dropped = err.dropped ? 'This browser told your password manager to remove it.' : 'This browser cannot remove it, so it stays in your password manager.'
      return `This passkey is from the old app and no longer works. ${dropped} If you already made a new Forest passkey, tap ${USE} and pick the other one. If not, ${ifNone}.`
    }
    if (err instanceof MadeNotOpened) return `Your new passkey was made, but it did not open. Tap ${USE} to open it.`
    if (err instanceof SameManager) return `This password manager already keeps your Forest passkey. Tap ${USE} to use it.`
    if (err instanceof NoPrf) {
      return err.made
        ? `This browser or password manager cannot keep a Forest passkey. Tap ${NEW} again and save it in another password manager, or use another device.`
        : 'This browser or password manager cannot open this Forest passkey. Try again from another password manager or device.'
    }
    if (err instanceof NoKind) return `This passkey is not one Forest can use. If you have another Forest passkey, tap ${USE} and pick it. If not, ${ifNone}.`
    if (err instanceof InAppBrowser) return 'This page is open inside another app, where passkeys cannot work. Open it in your browser.'
    if (err instanceof OldBrowser) return 'This browser cannot make or use a Forest passkey. Update it, or use another browser or device.'
    if (err instanceof BackupRemoved) return `This backup was removed. Tap ${USE} and pick your main passkey or another backup.`
    if (err instanceof BackupNotFound) return `No host holds this backup. Tap ${USE} and pick your main passkey.`
    if (err instanceof CannotReach) return 'The hosts could not be reached to open this passkey. Check your connection and try again.'
    return null
  }

  function stand({ line, detail = '' }: Said) {
    $('stand').textContent = line
    $('stand-detail').textContent = detail
  }

  /** A try that failed, said in the two lines, with the passkey still in use; a passkey this device knows that gave no secret is forgotten. */
  function failed(err: unknown, tried: Try): Said {
    if (err instanceof NoPrf && err.id) forget(err.id)
    const still = passkey ? ` ${whose(passkey)} is still in use.` : ''
    const line = sentence(err, tried)
    const said = line ? { line: line + still, detail: errorName(err) } : { line: `That did not work. Try again; the line below says what stopped it.${still}`, detail: `${errorName(err)}: ${(err as Error).message}` }
    stand(said)
    return said
  }

  /** The passkey that answered, remembered, unlocked and its seed held from now. A backup's is the seed its folder holds. */
  async function inWith(steps: Steps, how: string, answer: Passkey) {
    steps.say(how)
    steps.say(`passkey id: ${answer.id.slice(0, 8)}…, kind: ${answer.kind}`)
    steps.check('its secret is 32 bytes', answer.secret.length === 32)
    const k = { id: answer.id, kind: answer.kind }
    remember(k)
    const seed = await steps.time(answer.kind === 'main' ? 'unlock: nothing read' : "unlock: the backup's folder read", () => unlock(answer, HOSTS))
    passkey = k
    hold.hold(k.id, seed)
    stand({ line: standing() })
    await unlocked?.(steps)
  }

  button('in-use', 'passkey', async (steps) => {
    const list = anyNext ? [] : known()
    const tried: Try = list.length ? 'known' : 'any'
    anyNext = false
    steps.say(list.length ? `asks for the ${list.length} passkey${list.length === 1 ? '' : 's'} this device knows` : `the browser's own window, for any Forest passkey${known().length ? ': the ones this device knows did not answer' : ''}`)
    try {
      await inWith(steps, 'a passkey answered', await steps.time('ask', () => ask({ allow: list })))
    } catch (err) {
      if (tried === 'known' && err instanceof NoAnswer) anyNext = true
      failed(err, tried)
    }
  })

  if (makes) {
    button('new-here', 'passkey', async (steps) => {
      try {
        await inWith(steps, `made a new passkey, named ${passkeyName()}`, await steps.time('make a passkey', () => make({ exclude: known().map((k) => k.id) })))
      } catch (err) {
        if (err instanceof MadeNotOpened) remember({ id: err.id, kind: err.kind })
        failed(err, 'make')
      }
    })
  }

  void (async () => {
    stand({ line: standing() })
    const refusal = passkey ? null : await browserRefusal()
    if (refusal) failed(refusal, 'any')
  })()

  return {
    current: () => passkey,
    withSeed<T>(action: (seed: Uint8Array) => Promise<T>, k: Known | null = passkey): Promise<T> {
      if (!k) throw new Plain(`${none} ${makes ? 'Both buttons are' : 'The button is'} at the top of this page.`)
      const asked = async () => {
        try {
          const seed = await unlock(await ask({ allow: [k] }), HOSTS)
          stand({ line: standing() })
          return seed
        } catch (err) {
          const said = failed(err, 'again')
          throw new Plain(`${said.line}\n${said.detail}`)
        }
      }
      return hold.withHeld(k.id, asked, action)
    },
  }
}
