/**
 * Serialize account cookie writes across tabs until the response and its confirmation have arrived.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { browserLocks, browserWindow } from "@beep/browser/Window"

import { holdLock } from "@inventory/client/Locks.browser"

/**
 * Keep a later menu selection from racing a pending proof response. Older browsers retain the host account checks.
 *
 * **Details**
 *
 * When {@link browserLocks} finds the Web Locks API, {@link holdLock} keeps the selection exclusive until the
 * write finishes.
 *
 * @category combinators
 */
export const withAccountSelection = <A, E, R>(write: Effect.Effect<A, E, R>) =>
  Effect.scoped(
    Effect.gen(function* () {
      const locks = O.flatMap(browserWindow(), browserLocks)
      if (O.isSome(locks)) {
        yield* holdLock({ locks: locks.value, name: "inventory:account:selection", options: { mode: "exclusive" } })
      }
      return yield* write
    })
  )
