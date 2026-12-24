/**
 * Push an organization's model-call count and the UTC day of its latest call. The organization identifies the view's
 * key. The state advances only when the next call arrives, so `leftOn` combines the saved count with the reader's clock.
 *
 * **Details**
 *
 * Any current member of the requested organization, including a viewer, may read its count. `validate` checks the
 * key against the session's organization and asks `SessionLookup` whether the member is still enrolled. A filter does
 * not grant access.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { Allowance } from "./Allowance.aggregate.ts"
import { AllowanceNotFound } from "./Allowance.rejection.ts"
import { UtcDay } from "./Allowance.state.ts"

/**
 * The day of an organization's last model call, and how many calls that day took
 *
 * **Details**
 *
 * The day of the allowance's last call and how many calls it took: no call yet reads day 0 and none taken.
 *
 * @see {@link AllowanceTodayState.Encoded} for the `day` and `taken` fields
 * @category models
 */
export class AllowanceTodayState extends S.Opaque<AllowanceTodayState, { readonly brand: unique symbol }>()(
  S.Struct({
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day of the last call, as days since 1970-01-01" })),
    taken: S.Natural.pipe(S.annotateKey({ description: "How many calls that day took" }))
  }).pipe(
    $I.annotate("AllowanceTodayState", {
      description: "The day of an organization's last model call, and how many calls that day took"
    })
  )
) {
  /** Count one call on its event's UTC day. */
  static readonly countCallOn: {
    /**
     * Data-first. Apply the new call to a particular state.
     *
     * **Example** (Start a new count on the event's next UTC day)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
     *
     * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
     * const state = AllowanceTodayState.make({ day, taken: 17 })
     *
     * const nextDay = DateTime.makeUnsafe("2026-12-02T00:00:00Z")
     *
     *      AllowanceTodayState.countCallOn(state, nextDay).taken
     *      // => 1
     * ```
     */
    (s: AllowanceTodayState, day: UtcDay): AllowanceTodayState
    /**
     * Data-last. Set the event's day before applying the update.
     *
     * **Example** (Count another call on the same UTC day)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     *
     * import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
     *
     * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
     * const state = AllowanceTodayState.make({ day, taken: 17 })
     *
     * const countToday = AllowanceTodayState.countCallOn(day)
     *
     *      countToday(state).taken
     *      // => 18
     * ```
     */
    (day: UtcDay): (s: AllowanceTodayState) => AllowanceTodayState
  } = dual(2, (s: AllowanceTodayState, day: UtcDay): AllowanceTodayState =>
    AllowanceTodayState.make(DateTime.Equivalence(day, s.day) ? { day: s.day, taken: s.taken + 1 } : { day, taken: 1 })
  )

  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace AllowanceTodayState {
  /**
   * The UTC epoch day and count sent to a viewer of the allowance.
   *
   * @see {@link AllowanceTodayState} for the schema that checks the `day` and `taken` fields
   * @category models
   */
  export interface Encoded {
    readonly day: UtcDay.Encoded
    readonly taken: number
  }
}

/**
 * How many of the day's model calls an organization has taken, on the day of its last call
 *
 * **Details**
 *
 * One organization's count of the day's model calls, as a member's screen follows it.
 *
 * @category models
 */
export class AllowanceToday extends Domain.View(
  "AllowanceToday",
  {
    from: [Allowance],
    key: Allowance,
    middleware: [Session],
    rejects: [AllowanceNotFound, StorageUnavailable],
    state: AllowanceTodayState,
    initial: AllowanceTodayState.make({ day: DateTime.makeUnsafe(0), taken: 0 }),
    evolve: {
      CallTaken: (s, e) => AllowanceTodayState.countCallOn(s, e.day)
    },
    // Rebuild each key from its history with the UTC-midnight state.
    version: 1
  },
  $I.named("AllowanceToday", {
    description: "How many of the day's model calls an organization has taken, on the day of its last call"
  })
) {}

/**
 * The member reading an organization's allowance, as the member record holds them now: the actor, when the key is
 * their own organization and the record still holds them. A read of another organization's key, or by a member removed
 * since their session was read, is refused `AllowanceNotFound`. Both views of the allowance a member reads judge their
 * reader by it, and `AllowanceDays` asks the role it returns.
 *
 * @category programs
 */
export const memberReading = (sessions: SessionLookupShape) =>
  Effect.fn("Allowance.memberReading")(function* (
    organizationId: OrganizationId
  ): Effect.fn.Return<Member, AllowanceNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    if (organizationId !== actor.organizationId) return yield* AllowanceNotFound.make({})
    const stillIn = yield* sessions.memberNow({ id: actor.memberId, organizationId: actor.organizationId })
    if (O.isNone(stillIn)) return yield* AllowanceNotFound.make({})
    return stillIn.value
  })

/**
 * Who may read a key of `AllowanceToday`: a member of the organization the key is, whatever their role, while the
 * organization's record still holds them. A member of another organization is refused `AllowanceNotFound`, on every
 * read and on every change while they watch; so is a member removed since their session was read, at the key's next
 * change, so a page left open receives nothing more (decision 22). The member record is read through the kernel's
 * `SessionLookup`, resolved when the Layer is built, since `validate` may read only what the middleware provides.
 *
 * @category layers
 */
export const AllowanceTodayLive = AllowanceToday.toLayer(
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    const reader = memberReading(sessions)
    return Effect.fn("AllowanceToday.validate")(function* (request): Effect.fn.Return<
      void,
      AllowanceNotFound | StorageUnavailable,
      CurrentActor
    > {
      yield* reader(request.key.id)
    })
  })
)
