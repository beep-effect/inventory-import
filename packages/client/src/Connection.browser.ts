/**
 * The connection coming back, as the window says it: the browser says it is online, or the page says to itself that
 * the server answered a request. The one thing not to break: the event's name, `inventory:server-answered`, is the
 * window's and stays byte for byte; only `serverAnswered` sends it and only `heardWhenBack` listens for it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { browserWindow } from "@beep/browser/Window"

import { statusMayPass } from "./SayError.rules.ts"

/** The event the page sends itself when the server has answered a request. */
const answered = "inventory:server-answered"

/**
 * The server answered a request with this status: said to whatever waits for the connection to be back. The server's
 * own failure, and its "too many requests", are no answer.
 *
 * @category programs
 */
export const serverAnswered = (status: number): void => {
  if (statusMayPass(status)) return
  O.map(browserWindow(), (window) => window.dispatchEvent(new Event(answered)))
}

/**
 * Calls `online` each time the browser says it is online, and `answered` each time the server answers a request, from
 * now until the answered function is called, which takes both listeners off. None where the page has no window:
 * nothing is listened for.
 *
 * @category programs
 */
export const heardWhenBack = (back: {
  readonly online: () => void
  readonly answered: () => void
}): O.Option<() => void> =>
  O.map(browserWindow(), (window) => {
    window.addEventListener("online", back.online)
    window.addEventListener(answered, back.answered)
    return () => {
      window.removeEventListener("online", back.online)
      window.removeEventListener(answered, back.answered)
    }
  })
