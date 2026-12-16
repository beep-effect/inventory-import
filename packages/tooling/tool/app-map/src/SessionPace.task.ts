/**
 * Keep the API host's rolling budget and the operator's action interval for the lifetime of a mapping session.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Semaphore from "effect/Semaphore"

import { Decision } from "./Guard.rules.ts"
import { countsAgainstBudget } from "./RequestGuard.rules.ts"
import type { Target } from "./Target.schema.ts"

const minute = 60_000_000_000n
/** A refusal or an unknown persisted query is returned at once, never held for the budget. */
const isFinal = (decision: Decision): boolean =>
  Decision.guards.Refuse(decision) || Decision.guards.PersistedQueryNotFound(decision)

/** A request is judged again after waiting. Actions and background API requests use independent clocks.
 * @category models
 */
export interface SessionPace {
  /**
   * Judge one request against the API host's rolling minute, waiting while the budget is full.
   *
   * **Details**
   *
   * The judge is given how many API requests were let through in the last minute. A request to another host, or
   * outside the target's API paths, is judged at once with a count of nought. A refusal or an unknown persisted query is returned at once, never held
   * for the budget; only a pass takes a place in it.
   */
  readonly request: {
    /**
     * Data-last: the judge first, then the URL it judges.
     *
     * **Example** (Judging every URL with the same judge)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { pass } from "./Guard.rules.ts"
     * import type { SessionPace } from "./SessionPace.task.ts"
     * import { makeSessionPace } from "./SessionPace.task.ts"
     *
     * const program = Effect.gen(function* () {
     *   const pace: SessionPace = yield* makeSessionPace({
     *     apiHost: "api.test",
     *     pace: { requestsPerMinute: 2, actionIntervalMs: 3000 }
     *   })
     *   const judge = pace.request(() => pass)
     *   return yield* judge("https://api.test/records")
     * })
     * const decision = Effect.runSync(program)
     * decision._tag
     * // => "Pass"
     * ```
     */
    (decide: (apiRequestsLastMinute: number) => Decision): (url: string) => Effect.Effect<Decision>
    /**
     * Data-first: the URL and its judge.
     *
     * **Example** (Passing a request to another host at once)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { pass } from "./Guard.rules.ts"
     * import type { SessionPace } from "./SessionPace.task.ts"
     * import { makeSessionPace } from "./SessionPace.task.ts"
     *
     * const program = Effect.gen(function* () {
     *   const pace: SessionPace = yield* makeSessionPace({
     *     apiHost: "api.test",
     *     pace: { requestsPerMinute: 2, actionIntervalMs: 3000 }
     *   })
     *   return yield* pace.request("https://static.test/image.png", () => pass)
     * })
     * const decision = Effect.runSync(program)
     * decision._tag
     * // => "Pass"
     * ```
     */
    (url: string, decide: (apiRequestsLastMinute: number) => Decision): Effect.Effect<Decision>
  }
  readonly action: <A, E, R>(perform: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}

/** Create one budget shared by the guard before and after the profile restart.
 * @category constructors
 */
export const makeSessionPace = Effect.fn("Map.makeSessionPace")(function* (
  target: Pick<Target, "pace" | "apiHost" | "apiPaths">
): Effect.fn.Return<SessionPace> {
  const clock = yield* Clock.Clock
  const actions = yield* Semaphore.make(1)
  const interval = BigInt(target.pace.actionIntervalMs) * 1_000_000n
  let previousAction: bigint | undefined
  let released: ReadonlyArray<bigint> = []
  // Read the clock, judge and reserve without yielding, so a refusal can return immediately. Succeeds with the
  // decision; fails with how long to wait before judging again.
  const admit = (decide: (count: number) => Decision): Result.Result<Decision, Duration.Duration> => {
    const now = clock.monotonicTimeNanosUnsafe()
    released = A.filter(released, (started) => started > now - minute)
    const decision = decide(released.length)
    if (isFinal(decision)) return Result.succeed(decision)
    const oldest = released[0]
    if (oldest === undefined || released.length < target.pace.requestsPerMinute) {
      if (Decision.guards.Pass(decision)) released = A.append(released, now)
      return Result.succeed(decision)
    }
    return Result.fail(Duration.nanos(oldest + minute - now))
  }
  const request: SessionPace["request"] = dual(
    2,
    Effect.fn("Map.admitRequest")(function* (
      url: string,
      decide: (count: number) => Decision
    ): Effect.fn.Return<Decision> {
      const parsed = URL.parse(url)
      if (parsed === null || !countsAgainstBudget(target, parsed)) return decide(0)
      while (true) {
        const admitted = admit(decide)
        if (Result.isSuccess(admitted)) return admitted.success
        // Wait outside the judging section.
        yield* clock.sleep(admitted.failure)
      }
    })
  )
  const action = <A, E, R>(perform: Effect.Effect<A, E, R>) =>
    actions.withPermit(
      Effect.gen(function* () {
        while (previousAction !== undefined) {
          const remaining = previousAction + interval - clock.monotonicTimeNanosUnsafe()
          if (remaining <= 0n) break
          yield* clock.sleep(Duration.nanos(remaining))
        }
        previousAction = clock.monotonicTimeNanosUnsafe()
        return yield* perform
      })
    )
  return { request, action }
})
