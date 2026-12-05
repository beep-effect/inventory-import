/**
 * The one event of an allowance, and what it makes of an allowance.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import * as Domain from "@alchemy.run/domain"

import { withStatics } from "@beep/schema/SchemaUtils"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

import { $I } from "../../internal/identity.ts"
import * as AllowanceState from "../Allowance.state.ts"

// literal-case: historical usage events still carry these case spellings
const PriorPurpose = S.Literals(["view", "check", "suggest"])
type PriorPurpose = typeof PriorPurpose.Type
const purposeOf = {
  View: "View",
  Check: "Check",
  Suggest: "Suggest",
  view: "View",
  check: "Check",
  suggest: "Suggest"
} as const
const recordedPurpose = S.Union([ModelCallPurpose, PriorPurpose]).pipe(
  S.decodeTo(
    ModelCallPurpose,
    SchemaTransformation.transform({
      decode: (purpose) => purposeOf[purpose],
      encode: (purpose): ModelCallPurpose | PriorPurpose => purpose
    })
  )
)

/**
 * One call counted, against the day it counts for: a later day's first call names its own day.
 *
 * **Details**
 *
 * It keeps the organization, the day, who asked and for what (Benjamin, 2026-11-26: "Org, day, who, purpose").
 *
 * @category events
 * @since 0.0.0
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
 * A new day keeps the organization it holds: the key is the organization, and trial 9's prover found a command for
 * another organization changing it from a state no real run reaches when the event's was taken.
 *
 * @category behavior
 * @since 0.0.0
 */
export const evolve: {
  (e: Event): (s: AllowanceState.State) => AllowanceState.State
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
          })
  })
)
