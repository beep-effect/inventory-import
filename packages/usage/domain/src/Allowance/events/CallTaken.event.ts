/**
 * The event of a call taken from an allowance, and what it makes of an allowance. The one thing not to break: a call
 * counts against the day its event names, and a new day starts at one.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import * as AllowanceState from "../Allowance.state.ts"

// What a stored call names: a purpose a call is sent with (`ModelCallPurpose`), or `Check`, which no call is sent with
// any more and calls stored before its endpoint went still carry.
const RecordedPurpose = LiteralKit(["View", "Check", "Suggest", "Score"]).pipe(
  $I.annotate("RecordedPurpose", { description: "What a stored model call was for" })
)
type RecordedPurpose = typeof RecordedPurpose.Type
// literal-case: historical usage events still carry these case spellings
const PriorPurpose = S.Literals(["view", "check", "suggest"])
type PriorPurpose = typeof PriorPurpose.Type
const purposeOf = {
  View: "View",
  Check: "Check",
  Suggest: "Suggest",
  Score: "Score",
  view: "View",
  check: "Check",
  suggest: "Suggest"
} as const
const recordedPurpose = S.Union([RecordedPurpose, PriorPurpose]).pipe(
  S.decodeTo(
    RecordedPurpose,
    SchemaTransformation.transform({
      decode: (purpose) => purposeOf[purpose],
      encode: (purpose): RecordedPurpose | PriorPurpose => purpose
    })
  )
)

/**
 * One model call was taken from an organization's allowance for the day
 *
 * **Details**
 *
 * One call counted, against the day it counts for: a later day's first call names its own day.
 *
 * The event retains the organization, UTC day, member and call purpose.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "CallTaken",
  {
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The organization whose allowance the call is from" })
    ),
    day: AllowanceState.UtcDay.pipe(
      S.annotateKey({ description: "The UTC day it counts against, as days since 1970-01-01" })
    ),
    by: MemberId.pipe(S.annotateKey({ description: "The member who asked for the call" })),
    purpose: recordedPurpose.pipe(S.annotateKey({ description: "What the call was for" }))
  },
  $I.named("CallTaken", { description: "One model call was taken from an organization's allowance for the day" })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

/**
 * What an allowance is after `CallTaken`: one more call on the day it holds, or the event's day with its first.
 *
 * **Details**
 *
 * A closed day is left behind the same way: the event's later day starts at one, and a call that still names the
 * closed day counts one more than the day closed with.
 *
 * A new day keeps the organization it holds: the key is the organization, and trial 9's prover found a command for
 * another organization changing it from a state no real run reaches when the event's was taken.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Capture an event before folding it into state.
   *
   * **Example** (Apply the first call to a fresh allowance)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Event, evolve } from "@inventory/usage-domain/Allowance/events/CallTaken.event"
   *
   * import { Fresh, State } from "../Allowance.state.ts"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const by = MemberId.make("mem_ana")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const event = Event.make({ organizationId, day, by, purpose: "View" })
   *
   *
   * const applyEvent = evolve(event)
   * const current = applyEvent(Fresh.make({}))
   *
   * State.match(current, { Fresh: () => 0, Counting: (counting) => counting.taken, Closed: () => 0 })
   * // => 1
   * ```
   */
  (e: Event): (s: AllowanceState.State) => AllowanceState.State
  /**
   * Data-first. Fold the recorded event into the saved state immediately.
   *
   * **Example** (Increment the count on an already counted day)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Event, evolve } from "@inventory/usage-domain/Allowance/events/CallTaken.event"
   *
   * import { Counting, State } from "../Allowance.state.ts"
   *
   * const organizationId = OrganizationId.make("org_prairie")
   * const by = MemberId.make("mem_ana")
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const event = Event.make({ organizationId, day, by, purpose: "View" })
   *
   *
   * const current = Counting.make({ organizationId, day, taken: 3 })
   * const next = evolve(current, event)
   *
   * State.match(next, { Fresh: () => 0, Counting: (counting) => counting.taken, Closed: () => 0 })
   * // => 4
   * ```
   */
  (s: AllowanceState.State, e: Event): AllowanceState.State
} = dual(2, (s: AllowanceState.State, e: Event): AllowanceState.State =>
  AllowanceState.State.match(s, {
    Fresh: () => AllowanceState.Counting.make({ organizationId: e.organizationId, day: e.day, taken: 1 }),
    Counting: (counting) =>
      DateTime.Equivalence(counting.day, e.day)
        ? AllowanceState.Counting.make({
            organizationId: counting.organizationId,
            day: counting.day,
            taken: counting.taken + 1
          })
        : AllowanceState.Counting.make({
            organizationId: counting.organizationId,
            day: e.day,
            taken: 1
          }),
    // A call on the closed day itself (a clock behind it) opens it again, one more than it closed with.
    Closed: (closed) =>
      AllowanceState.Counting.make({
        organizationId: closed.organizationId,
        taken: DateTime.Equivalence(closed.day, e.day) ? closed.taken + 1 : 1,
        day: e.day
      })
  })
)
