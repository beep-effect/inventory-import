/**
 * Captures the demo fragment before the page runtime or telemetry starts.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { captureDemoFragment } from "@inventory/access-web/Session/DemoFragment.browser"

let launch = O.fromUndefinedOr(globalThis.window).pipe(O.flatMap(captureDemoFragment))

/**
 * Whether this page opened from a demo link.
 *
 * @category constants
 */
export const openedFromDemoLink = O.isSome(launch)

/**
 * The redacted proof still held by this page.
 *
 * @category getters
 */
export const demoEntry = () => O.flatten(launch)

/**
 * Drop the proof after redemption or when the person closes the entry screen.
 *
 * @category programs
 */
export const forgetDemoEntry = (): void => {
  launch = O.none()
}
