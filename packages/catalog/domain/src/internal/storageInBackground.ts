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
 * **Example** (Retain the storage refusal as the background defect)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 * import * as Result from "effect/Result"
 * import { StorageUnavailable } from "@inventory/kernel/Storage"
 * import { storageInBackground } from "./storageInBackground.ts"
 *
 * const refusal = StorageUnavailable.make({ during: "Write" })
 * const failed = Effect.fail(refusal).pipe(storageInBackground)
 * const defect = failed.pipe(Effect.runSyncExit, Exit.findDefect)
 *
 * Result.isSuccess(defect) && defect.success === refusal // => true
 * ```
 *
 * @category combinators
 */
export const storageInBackground = <A, R>(
  effect: Effect.Effect<A, StorageUnavailable, R>
): Effect.Effect<A, never, R> => Effect.catchTag(effect, "StorageUnavailable", (refused) => Effect.die(refused))
