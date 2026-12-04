/**
 * How many model calls an organization has taken on the day of its last call, kept per allowance and pushed live to a
 * reader. The organization is the key, never the state (`initial` is one value for every key), and the forty stay
 * the aggregate's. What is left on a given day is not a field and not `computed`: `computed` sees the state only
 * (`@alchemy.run/domain/src/View.ts:277`, kept as the static `computed` at :561), and the view moves only when a call
 * is taken, so after midnight UTC it still holds yesterday's count until the first call of the new day.
 * `leftOn` (`AllowanceLeft.rules.ts`) works it out from the state and today's day number.
 *
 * Who may read it: every member of the key's organization, viewers included, and nobody else (Benjamin, 2026-11-26:
 * "No screen yet; any member may read"). Before move 6 the member record is the `member` table, read through the
 * kernel's `SessionLookup`: `validate` compares the key with the actor's organization, then asks whether the record
 * still holds the actor (decision 22). The one thing not to break: a filter never grants access, so every read of a
 * key goes through `validate`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { Allowance } from "./Allowance.aggregate.ts"
import { AllowanceNotFound } from "./Allowance.rejection.ts"
import { UtcDay } from "./Allowance.state.ts"

/** The day of the allowance's last call and how many calls it took: no call yet reads day 0 and none taken. */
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
    (s: AllowanceTodayState, day: number): AllowanceTodayState
    (day: number): (s: AllowanceTodayState) => AllowanceTodayState
  } = dual(2, (s: AllowanceTodayState, day: number): AllowanceTodayState =>
    AllowanceTodayState.make(day === s.day ? { day: s.day, taken: s.taken + 1 } : { day, taken: 1 })
  )
}
/** `AllowanceTodayState` on the wire. */
export declare namespace AllowanceTodayState {
  export interface Encoded {
    readonly day: UtcDay.Encoded
    readonly taken: number
  }
}

/** One organization's count of the day's model calls, as a member's screen follows it. */
export class AllowanceToday extends Domain.View(
  "AllowanceToday",
  {
    from: [Allowance],
    key: Allowance,
    middleware: [Session],
    rejects: [AllowanceNotFound, StorageUnavailable],
    state: AllowanceTodayState,
    initial: AllowanceTodayState.make({ day: 0, taken: 0 }),
    evolve: {
      CallTaken: (s, e) => AllowanceTodayState.countCallOn(s, e.day)
    },
    // The library's count of changes to what the view computes, 0 by default (`@alchemy.run/domain/src/View.ts:260`):
    // a bump rebuilds every key from the history. The view has never been deployed, so nothing is rebuilt from an
    // earlier version and it starts at 0. Once a deploy is kept, raise it with any change to what the view computes
    // (`View.ts:260-263`): `evolve`, `emit`, `keyOf`, `state`, or the events and sources it reads (`from`).
    version: 0
  },
  $I.named("AllowanceToday", {
    description: "How many of the day's model calls an organization has taken, on the day of its last call"
  })
) {}

/**
 * Who may read a key of `AllowanceToday`: a member of the organization the key is, whatever their role, while the
 * organization's record still holds them. A member of another organization is refused `AllowanceNotFound`, on every
 * read and on every change while they watch; so is a member removed since their session was read, at the key's next
 * change, so a page left open receives nothing more (decision 22). The member record is read through the kernel's
 * `SessionLookup`, resolved when the Layer is built, since `validate` may read only what the middleware provides.
 */
export const AllowanceTodayLive = AllowanceToday.toLayer(
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return Effect.fn("AllowanceToday.validate")(function* (request): Effect.fn.Return<
      void,
      AllowanceNotFound | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      if (request.key.id !== actor.organizationId) return yield* AllowanceNotFound.make({})
      const wrapSchemaIssue = Effect.mapError((issue: SchemaIssue.Issue) => new S.SchemaError(issue))
      const ids = yield* Effect.all(
        {
          id: MemberId.makeEffect(actor.memberId).pipe(wrapSchemaIssue),
          organizationId: OrganizationId.makeEffect(actor.organizationId).pipe(wrapSchemaIssue)
        },
        { concurrency: 1 }
      ).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "Usage session supplied invalid kernel IDs" }))
        )
      )
      const stillIn = yield* sessions.memberNow(ids)
      if (O.isNone(stillIn)) return yield* AllowanceNotFound.make({})
    })
  })
)
