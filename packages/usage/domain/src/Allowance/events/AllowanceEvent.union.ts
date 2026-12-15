/**
 * Every event an allowance folds, as one union told by its `_tag`: what the transition rules read to tell a call
 * taken from a day closed. The one thing not to break: an event added to the aggregate is added here, or no rule can
 * tell it apart.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

import { $I } from "../../internal/identity.ts"
import type { UtcDay } from "../Allowance.state.ts"
import * as CallTaken from "./CallTaken.event.ts"
import * as DayClosed from "./DayClosed.event.ts"

/**
 * An event an allowance folds: a call taken, or a day closed with its total
 *
 * **Details**
 *
 * The cases are told by `_tag`, read with the union's `guards`.
 *
 * **Example** (Read the count a closing records)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as S from "effect/Schema"
 *
 * import { OrganizationId } from "@inventory/kernel/Ids"
 * import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
 * import * as DayClosed from "@inventory/usage-domain/Allowance/events/DayClosed.event"
 *
 * type Recorded = S.Schema.Type<(typeof Allowance.definition.events)[number]>
 * const callsOf = (event: Recorded): number => (S.is(DayClosed.Event)(event) ? event.calls : 1)
 *
 * const organizationId = OrganizationId.make("org_prairie")
 * callsOf(DayClosed.Event.make({ organizationId, day: DateTime.makeUnsafe("2026-12-01T00:00:00Z"), calls: 3 })) // => 3
 * ```
 *
 * @category models
 */
export const AllowanceEvent = S.Union([CallTaken.Event, DayClosed.Event]).pipe(
  $I.annotate("AllowanceEvent", {
    description: "An event an allowance folds: a call taken, or a day closed with its total"
  }),
  S.toTaggedUnion("_tag")
)
export type AllowanceEvent = typeof AllowanceEvent.Type
export declare namespace AllowanceEvent {
  /**
   * The `AllowanceEvent` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "CallTaken"
        readonly organizationId: OrganizationId.Encoded
        readonly day: UtcDay.Encoded
        readonly by: MemberId.Encoded
        readonly purpose: ModelCallPurpose.Encoded | "view" | "check" | "suggest"
      }
    | {
        readonly _tag: "DayClosed"
        readonly organizationId: OrganizationId.Encoded
        readonly day: UtcDay.Encoded
        readonly calls: number
      }
}
