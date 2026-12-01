/**
 * What both browser journeys read the same way: where a browser may be, the development server's words without their
 * colour, when those words say the server serves its port, and what a page threw.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * The places a browser is looked for: the one CHROME_PATH names, or else the usual places, in order.
 *
 * @example
 * browserPlaces(O.some("/opt/chrome")) // ["/opt/chrome"]
 * browserPlaces(O.none()) // ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"]
 *
 * @category rules
 */
export const browserPlaces = (named: O.Option<string>): ReadonlyArray<string> =>
  O.match(named, {
    onNone: () => ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"],
    onSome: (place) => [place]
  })

/** A terminal's colour code: the escape character, `[`, numbers and `;`, then `m`. */
const colour = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g")

/**
 * Text without the terminal's colour codes. On CI (`CI` is set) Vite colours its address and prints the port in bold,
 * so the text `localhost:<port>` is only there once they are taken out.
 *
 * @category rules
 */
export const withoutColour = (text: string): string => Str.replace(colour, "")(text)

/**
 * Whether the server's words so far say it serves `port`. A server left running by another checkout never says so,
 * so it is never mistaken for this one.
 *
 * @category rules
 */
export const servesOn = (input: { readonly said: string; readonly port: number }): boolean =>
  Str.includes(`localhost:${input.port}`)(input.said)

/**
 * The website's origin once Alchemy has started it. The Model Worker reports its own origin separately.
 * @category rules
 */
export const catalogOrigin = (said: string): O.Option<string> =>
  Str.match(/\[Website\] ready at (http:\/\/localhost:\d+)\r?\n/)(said).pipe(O.flatMap(A.get(1)))

/**
 * How long the development server has to say it serves its port.
 *
 * @category constants
 */
export const serverLimit = "180 seconds"

/**
 * The failure kept for what a page threw, written as `Formatter.format` writes it (`Error: ...`).
 *
 * @category rules
 */
export const threwLine = (thrown: unknown): string => `the page threw: ${Formatter.format(thrown)}`
