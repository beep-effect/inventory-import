/**
 * Count repeated policy refusals across both browser launches and terminate an uncertain observation.
 * @packageDocumentation
 */

import * as Crypto from "node:crypto"

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

const report = S.fromJsonString(
  S.Struct({
    refusals: S.Array(S.Struct({ signature: S.String, count: S.Int })),
    stopped: S.Boolean
  })
)

/** Keep request bodies, credentials and raw URLs out of the refusal receipt. A third identical refusal ends the run.
 * @category programs
 */
export const captureRefusals = Effect.fn("Map.captureRefusals")(function* () {
  const counts = new Map<string, number>()
  const ended = yield* Deferred.make<never, string>()
  let stopped = false
  const stop = (reason: string) => {
    stopped = true
    Deferred.doneUnsafe(ended, Effect.fail(reason))
  }
  return {
    onRefusal: (key: string, reason: string) => {
      const signature = Crypto.createHash("sha256").update(key).update("\0").update(reason).digest("hex")
      const count = (counts.get(signature) ?? 0) + 1
      counts.set(signature, count)
      if (count >= 3) stop("The same request was refused three times. The session ended.")
    },
    stop,
    untilStopped: <A, E, R>(work: Effect.Effect<A, E, R>) => work.pipe(Effect.raceFirst(Deferred.await(ended))),
    isStopped: () => stopped,
    receipt: Effect.suspend(() =>
      S.encodeEffect(report)({
        refusals: A.map(A.fromIterable(counts), ([signature, count]) => ({ signature, count })),
        stopped
      })
    )
  }
})
