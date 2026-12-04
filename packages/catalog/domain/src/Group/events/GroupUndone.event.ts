/**
 * One event of an act on a group, and what it makes of a group.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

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
  { description: "An act on a group of rows was taken back" }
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
 * import * as ImportKey from "../../values/ImportKey.id.ts"
 * import * as GroupState from "../Group.state.ts"
 * import * as GroupUndone from "./GroupUndone.event.ts"
 *
 * const decided = GroupState.Decided.make({
 *   importId: ImportKey.ImportKey.make("imp-1"),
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
 * GroupState.guards.Decided(undone) && undone.rows // => '["row-1","row-2"]'
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Group/events/GroupUndone.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(e)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (e: Event): (s: GroupState.State) => GroupState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Group/events/GroupUndone.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(s, e)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: GroupState.State, e: Event): GroupState.State
} = dual(2, (s: GroupState.State, e: Event): GroupState.State =>
  GroupState.guards.Decided(s) ? GroupState.Decided.make({ ...s, standing: Undone.make({ at: e.change }) }) : s
)
