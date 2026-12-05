/**
 * Count repeated policy refusals across both browser launches and terminate an uncertain observation.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

const report = S.fromJsonString(
  S.Struct({
    refusals: S.Array(S.Struct({ signature: S.String, count: S.Int })),
    stopped: S.Boolean
  })
)

/**
 * Count one refusal under a fixed label and its reason.
 *
 * @category models
 */
export type Refusal = CaptureRefusals["onRefusal"]

/**
 * The refusal counter of one capture session, its stop and the receipt it writes.
 *
 * @category models
 */
export interface CaptureRefusals {
  /**
   * Count one refusal under a fixed label and its reason; the third of one kind stops the session.
   */
  readonly onRefusal: {
    /**
     * Data-last: the reason first, for refusals under one label.
     *
     * **Example** (Counting a refusal by its reason first)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import type { CaptureRefusals } from "./CaptureRefusals.task.ts"
     * import { captureRefusals } from "./CaptureRefusals.task.ts"
     *
     * const refusals: CaptureRefusals = Effect.runSync(captureRefusals())
     * pipe("HTTP", refusals.onRefusal("Denied path"))
     * ```
     */
    (reason: string): (key: string) => void
    /**
     * Data-first: the label and the reason.
     *
     * **Example** (Counting one refused request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import type { CaptureRefusals } from "./CaptureRefusals.task.ts"
     * import { captureRefusals } from "./CaptureRefusals.task.ts"
     *
     * const refusals: CaptureRefusals = Effect.runSync(captureRefusals())
     * refusals.onRefusal("HTTP", "Denied path")
     * ```
     */
    (key: string, reason: string): void
  }
  readonly stop: (reason: string) => void
  readonly untilStopped: <A, E, R>(work: Effect.Effect<A, E, R>) => Effect.Effect<A, E | string, R>
  readonly isStopped: () => boolean
  readonly receipt: Effect.Effect<string, S.SchemaError>
}

/**
 * The label of a refused socket the target lists in `capture.ignoredSockets`: logged like any refusal, never counted
 * toward the session's stop
 *
 * @category constants
 */
export const ignoredSocket = "socket-ignored"

/** Keep request bodies, credentials and raw URLs out of the refusal receipt. A third identical refusal ends the run.
 * @category programs
 */
export const captureRefusals = Effect.fn("Map.captureRefusals")(function* (): Effect.fn.Return<CaptureRefusals> {
  const counts = MutableHashMap.empty<string, number>()
  // The receipt lists signatures in the order they were first refused.
  let order: ReadonlyArray<string> = []
  const ended = yield* Deferred.make<never, string>()
  let stopped = false
  const stop = (reason: string) => {
    stopped = true
    Deferred.doneUnsafe(ended, Effect.fail(reason))
  }
  /** Count a refusal by the hash of its label and reason; the third of one kind stops the session. */
  const onRefusal: Refusal = dual(2, (key: string, reason: string): void => {
    const signature = bytesToHex(sha256(utf8ToBytes(key + "\0" + reason)))
    const previous = MutableHashMap.get(counts, signature)
    if (O.isNone(previous)) order = A.append(order, signature)
    const count = O.getOrElse(previous, () => 0) + 1
    MutableHashMap.set(counts, signature, count)
    if (count >= 3 && key !== ignoredSocket) stop("The same request was refused three times. The session ended.")
  })
  return {
    onRefusal,
    stop,
    untilStopped: (work) => work.pipe(Effect.raceFirst(Deferred.await(ended))),
    isStopped: () => stopped,
    receipt: Effect.suspend(() =>
      S.encodeEffect(report)({
        refusals: A.map(order, (signature) => ({
          signature,
          count: counts.pipe(
            MutableHashMap.get(signature),
            O.getOrElse(() => 0)
          )
        })),
        stopped
      })
    )
  }
})
