/**
 * A storage refusal where no person waits: inside a projection or a saga's step, whose blocks take no failure (a
 * projection's handler fails with `never`; a saga's step with its declared rejections). It stays the defect it was
 * before the refusal was typed, now named by the refusal itself, so the runtime does with it what it did: a
 * projection's batch is given again, a saga's run is handled as Alchemy handles a defect. Its package's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * Dies with the `StorageUnavailable` itself, for an effect whose only failure is that refusal.
 *
 * **Details**
 *
 * `store.write(rows).pipe(storageInBackground)`
 *
 * @category combinators
 */
export const storageInBackground = <A, R>(
  effect: Effect.Effect<A, StorageUnavailable, R>
): Effect.Effect<A, never, R> => Effect.catchTag(effect, "StorageUnavailable", (refused) => Effect.die(refused))
