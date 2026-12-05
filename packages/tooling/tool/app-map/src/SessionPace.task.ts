/**
 * Keep the API host's rolling budget and the operator's action interval for the lifetime of a mapping session.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Semaphore from "effect/Semaphore"

import { Decision } from "./Guard.rules.ts"
import { countsAgainstBudget } from "./RequestGuard.rules.ts"
import type { Target } from "./Target.schema.ts"

const minute = 60_000_000_000n
// A refusal or a missing persisted query returns at once, whatever the budget.
const settles = (decision: Decision) =>
  Decision.guards.Refuse(decision) || Decision.guards.PersistedQueryNotFound(decision)

/** A request is judged again after waiting. Actions and background API requests use independent clocks.
 * @category models
 */
export interface SessionPace {
  /**
   * Judge one request against the budget, waiting while the decision is to hold.
   */
  readonly request: {
    /**
     * Data-last: the decision first, for a pipe over URLs.
     *
     * **Example** (Releasing a request in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { pass } from "./Guard.rules.ts"
     * import type { SessionPace } from "./SessionPace.task.ts"
     * import { makeSessionPace } from "./SessionPace.task.ts"
     *
     * const pace: SessionPace = Effect.runSync(
     *   makeSessionPace({ apiHost: "app.test", pace: { requestsPerMinute: 30, actionIntervalMs: 1000 } })
     * )
     * Effect.runSync(pipe("https://app.test/api/items", pace.request(() => pass))) === pass // => true
     * ```
     */
    (decide: (apiRequestsLastMinute: number) => Decision): (url: string) => Effect.Effect<Decision>
    /**
     * Data-first: the URL and the decision.
     *
     * **Example** (Releasing one request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pass } from "./Guard.rules.ts"
     * import type { SessionPace } from "./SessionPace.task.ts"
     * import { makeSessionPace } from "./SessionPace.task.ts"
     *
     * const pace: SessionPace = Effect.runSync(
     *   makeSessionPace({ apiHost: "app.test", pace: { requestsPerMinute: 30, actionIntervalMs: 1000 } })
     * )
     * Effect.runSync(pace.request("https://app.test/api/items", () => pass)) === pass // => true
     * ```
     */
    (url: string, decide: (apiRequestsLastMinute: number) => Decision): Effect.Effect<Decision>
  }
  readonly action: <A, E, R>(perform: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}

/** Create one budget shared by the guard before and after the profile restart.
 * @category programs
 */
export const makeSessionPace = Effect.fn("Map.makeSessionPace")(function* (
  target: Pick<Target, "pace" | "apiHost" | "apiPaths">
): Effect.fn.Return<SessionPace> {
  const clock = yield* Clock.Clock
  const actions = yield* Semaphore.make(1)
  const interval = BigInt(target.pace.actionIntervalMs) * 1_000_000n
  let previousAction: bigint | undefined
  let released: ReadonlyArray<bigint> = []
  // Count a released request against the budget at the time it was judged.
  const reserve = ({ decision, now }: { readonly decision: Decision; readonly now: bigint }) => {
    if (Decision.guards.Pass(decision)) released = A.append(released, now)
    return decision
  }
  /** Judge one request against the budget, waiting while the decision is to hold. */
  const request: SessionPace["request"] = dual(
    2,
    Effect.fn("Map.admitRequest")(function* (
      url: string,
      decide: (count: number) => Decision
    ): Effect.fn.Return<Decision> {
      const parsed = URL.parse(url)
      if (parsed === null || !countsAgainstBudget(target, parsed)) return decide(0)
      while (true) {
        // Read the clock, judge and reserve without yielding. Wait outside this section so a refusal can return immediately.
        const now = clock.monotonicTimeNanosUnsafe()
        released = A.filter(released, (started) => started > now - minute)
        const decision = decide(released.length)
        if (settles(decision)) return decision
        const oldest = released[0]
        if (oldest === undefined || released.length < target.pace.requestsPerMinute) return reserve({ decision, now })
        yield* clock.sleep(Duration.nanos(oldest + minute - now))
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
