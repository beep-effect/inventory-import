/**
 * The browser's window and navigator as calls that answer an Option. The one thing a reader must not break: there may
 * be no window or no navigator at all (server rendering, a test without a DOM, an older browser without Web Locks), so
 * every read is none there, never a throw.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/**
 * The actual browser window, absent during server rendering and tests without a DOM.
 *
 * @category getters
 */
export const browserWindow = (): O.Option<Window> => O.fromUndefinedOr(globalThis.window)

/**
 * Web Locks capability, absent in older browsers and tests.
 *
 * @category getters
 */
export const browserLocks = (): O.Option<LockManager> =>
  O.flatMap(O.fromUndefinedOr(globalThis.navigator), (navigator) => O.fromUndefinedOr(navigator.locks))

/**
 * The platform string the navigator names (a Mac's shortcuts differ): none where there is no navigator.
 *
 * @category getters
 */
export const platform = (): O.Option<string> =>
  O.map(O.fromUndefinedOr(globalThis.navigator), (navigator) => navigator.platform)
