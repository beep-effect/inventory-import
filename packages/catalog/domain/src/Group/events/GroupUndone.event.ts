/**
 * One event of an act on a group, and what it makes of a group.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Undone } from "../../values/ActStanding.value.ts"
import { Change } from "../../values/Change.value.ts"
import * as GroupState from "../Group.state.ts"

/**
 * An act on a group of rows was taken back
 *
 * **Details**
 *
 * `change` is the change of its import that took the act back.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "GroupUndone",
  { change: Change },
  $I.named("GroupUndone", { description: "An act on a group of rows was taken back" })
) {}

/**
 * What a group is after `GroupUndone`: the act, taken back by that change.
 *
 * **Details**
 *
 * Everything else the act decided stays as it was. A group no act was decided for is left as it is.
 *
 * **Example** (Take back a decided group)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
 * import * as GroupUndone from "@inventory/catalog-domain/Group/events/GroupUndone.event"
 *
 * const decided = GroupState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 5,
 *   by: "ana",
 *   step: "s-4",
 *   patch: '{"brand":"Acme"}',
 *   rows: '["row-1","row-2"]',
 *   count: 2,
 *   madeOn: 1,
 *   label: "Fill brand",
 *   under: 0
 * })
 * const undone = GroupUndone.evolve(decided, GroupUndone.Event.make({ change: 7 }))
 *
 * GroupState.guards.Decided(undone) && undone.standing.kind // => "Undone"
 * GroupState.guards.Decided(undone) && undone.standing.kind === "Undone" && undone.standing.at // => 7
 * GroupState.guards.Decided(undone) && undone.rows // => '["row-1","row-2"]'
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the group’s rows and record its undo)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
   * import * as GroupUndone from "@inventory/catalog-domain/Group/events/GroupUndone.event"
   *
   * const decided = GroupState.Decided.make({
   *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *   organizationId: "org-1",
   *   change: 5,
   *   by: "ana",
   *   step: "s-4",
   *   patch: '{"brand":"Acme"}',
   *   rows: '["row-1","row-2"]',
   *   count: 2,
   *   madeOn: 1,
   *   label: "Fill brand",
   *   under: 0
   * })
   * const event = GroupUndone.Event.make({ change: 7 })
   * const after = GroupUndone.evolve(event)(decided)
   *
   * GroupState.guards.Decided(after) && after.standing.kind === "Undone" && after.standing.at // => 7
   * GroupState.guards.Decided(after) && after.rows // => '["row-1","row-2"]'
   * ```
   */
  (e: Event): (s: GroupState.State) => GroupState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the group’s rows and record its undo)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
   * import * as GroupUndone from "@inventory/catalog-domain/Group/events/GroupUndone.event"
   *
   * const decided = GroupState.Decided.make({
   *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *   organizationId: "org-1",
   *   change: 5,
   *   by: "ana",
   *   step: "s-4",
   *   patch: '{"brand":"Acme"}',
   *   rows: '["row-1","row-2"]',
   *   count: 2,
   *   madeOn: 1,
   *   label: "Fill brand",
   *   under: 0
   * })
   * const event = GroupUndone.Event.make({ change: 7 })
   * const after = GroupUndone.evolve(decided, event)
   *
   * GroupState.guards.Decided(after) && after.standing.kind === "Undone" && after.standing.at // => 7
   * GroupState.guards.Decided(after) && after.rows // => '["row-1","row-2"]'
   * ```
   */
  (s: GroupState.State, e: Event): GroupState.State
} = dual(2, (s: GroupState.State, e: Event): GroupState.State =>
  GroupState.guards.Decided(s)
    ? GroupState.Decided.make(Struct.assign(s, { standing: Undone.make({ at: e.change }) }))
    : s
)
