// The test page's buttons: each runs an action and shows its lines, each step timed, and an error as
// its name, its code when it has one (the verifier's or the host's, as the inside gives it), and its
// message, after the step it stopped at. A button is off while its action runs.

import { HostSaid } from '../host/client.ts'

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const ms = (t: number) => `${t < 10 ? t.toFixed(1) : Math.round(t)} ms`

/** Each line of a step's output, and the time it took. */
export class Steps {
  readonly lines: string[] = []
  async time<T>(name: string, run: () => T | Promise<T>): Promise<T> {
    const began = performance.now()
    try {
      const value = await run()
      this.lines.push(`${name} took ${ms(performance.now() - began)}`)
      return value
    } catch (err) {
      this.lines.push(`${name} stopped after ${ms(performance.now() - began)}`)
      throw err
    }
  }
  say(line: string) {
    this.lines.push(line)
  }
  check(name: string, ok: boolean) {
    this.lines.push(`${name}: ${ok ? 'ok' : 'FAILED'}`)
  }
}

/**
 * An error as a line: its name, its code when it has one, and its message. The host's client names
 * no HostSaid, so it would show as Error: it is named here.
 */
export function errorLine(err: unknown): string {
  const e = err as Error & { code?: unknown }
  const name = err instanceof HostSaid ? 'HostSaid' : e.name
  return `ERROR ${name}${typeof e.code === 'string' ? ` ${e.code}` : ''}: ${e.message}`
}

/** A button that runs `action`, off till it ends, its lines shown in `out`, an error shown by errorLine; `done` runs after, whatever happened. */
export function button(id: string, out: string, action: (steps: Steps) => Promise<void>, done?: () => void) {
  const pressed = $<HTMLButtonElement>(id)
  pressed.addEventListener('click', async () => {
    if (pressed.disabled) return
    pressed.disabled = true
    const steps = new Steps()
    const shown = $(out)
    shown.textContent = '…'
    try {
      await action(steps)
    } catch (err) {
      steps.say(errorLine(err))
    }
    shown.textContent = steps.lines.join('\n')
    pressed.disabled = false
    done?.()
  })
}
