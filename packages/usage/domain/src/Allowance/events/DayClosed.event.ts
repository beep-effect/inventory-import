/**
 * The closing of one organization's day of model calls: the day and how many calls it took, recorded once, and what
 * the closing makes of an allowance. The one thing not to break: a day is closed from the count the allowance holds
 * for it, so the history's total is the count the day was refused at, never one carried forward.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import * as AllowanceState from "../Allowance.state.ts"

/**
 * One organization's UTC day of model calls was closed with its total
 *
 * **Details**
 *
 * Recorded by `CloseDay` once the clock is past the day, or by the first `TakeCall` of a later day when no `CloseDay`
 * came first. `calls` is the count the allowance held for the day when it closed.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "DayClosed",
  {
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose day was closed" })),
    day: AllowanceState.UtcDay.pipe(S.annotateKey({ description: "The UTC day closed, as days since 1970-01-01" })),
    calls: S.Int.pipe(S.annotateKey({ description: "How many model calls the day took" }))
  },
  $I.named("DayClosed", { description: "One organization's UTC day of model calls was closed with its total" })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

/**
 * What closing an allowance's day records: `DayClosed` with the counted day and its count, or nothing.
 *
 * **Details**
 *
 * Only a counting allowance has a day to close: a fresh one has none and a closed one was closed already. The first
 * call of a later day records this before its own `CallTaken`.
 *
 * **Example** (Close a counted day, and nothing for one already closed)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 *
 * import { OrganizationId } from "@inventory/kernel/Ids"
 * import { Closed, Counting } from "@inventory/usage-domain/Allowance/Allowance.state"
 * import { closing } from "@inventory/usage-domain/Allowance/events/DayClosed.event"
 *
 * const organizationId = OrganizationId.make("org_prairie")
 * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
 *
 * closing(Counting.make({ organizationId, day, taken: 12 })).length
 * // => 1
 * closing(Closed.make({ organizationId, day, taken: 12 })).length
 * // => 0
 * ```
 *
 * @category constructors
 */
export const closing = (s: AllowanceState.State): ReadonlyArray<Event> =>
  AllowanceState.guards.Counting(s)
    ? [Event.make({ organizationId: s.organizationId, day: s.day, calls: s.taken })]
    : []

/**
 * What an allowance is after `DayClosed`: the counting day closed with its count, anything else as it was.
 *
 * **Details**
 *
 * Only a counting allowance has a day to close. The closed state keeps the organization, the day and the count, so a
 * later day's first call starts at one and the history keeps the closed day's total.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Capture the closing before folding it into state.
   *
   * **Example** (Close a counting day)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { Counting, State } from "@inventory/usage-domain/Allowance/Allowance.state"
   * import { Event, evolve } from "@inventory/usage-domain/Allowance/events/DayClosed.event"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const close = evolve(Event.make({ organizationId, day, calls: 12 }))
   *
   * State.match(close(Counting.make({ organizationId, day, taken: 12 })), {
   *   Fresh: () => "fresh",
   *   Counting: () => "counting",
   *   Closed: (closed) => `closed with ${closed.taken}`
   * })
   * // => "closed with 12"
   * ```
   */
  (e: Event): (s: AllowanceState.State) => AllowanceState.State
  /**
   * Data-first. Fold the closing into the saved state immediately.
   *
   * **Example** (A fresh allowance has no day to close)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { Fresh, guards } from "@inventory/usage-domain/Allowance/Allowance.state"
   * import { Event, evolve } from "@inventory/usage-domain/Allowance/events/DayClosed.event"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   *
   * guards.Fresh(evolve(Fresh.make({}), Event.make({ organizationId, day, calls: 0 })))
   * // => true
   * ```
   */
  (s: AllowanceState.State, e: Event): AllowanceState.State
} = dual(2, (s: AllowanceState.State, _e: Event): AllowanceState.State =>
  AllowanceState.State.match(s, {
    Fresh: (fresh) => fresh,
    Counting: (open) =>
      AllowanceState.Closed.make({ organizationId: open.organizationId, day: open.day, taken: open.taken }),
    Closed: (shut) => shut
  })
)
