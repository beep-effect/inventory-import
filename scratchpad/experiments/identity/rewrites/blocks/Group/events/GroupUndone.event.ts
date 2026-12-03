// Ported from packages/catalog/domain/src/Group/events/GroupUndone.event.ts, its imports pointed at the package. One change: the block's last
// argument is `$I.named("GroupUndone", { description })` where it was `{ description }`.
/**
 * One event of an act on a group, and what it makes of a group.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { Undone } from "../../../../../../../packages/catalog/domain/src/values/ActStanding.value.ts"
import { Change } from "../../../../../../../packages/catalog/domain/src/values/Change.value.ts"
import { $I } from "../../internal/identity.ts"
import * as GroupState from "../../../../../../../packages/catalog/domain/src/Group/Group.state.ts"

/**
 * **Details**
 *
 * `change` is the change of its import that took the act back.
 *
 * @category events
 * @since 0.0.0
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
 * @category behavior
 * @since 0.0.0
 */
export const evolve: {
  (e: Event): (s: GroupState.State) => GroupState.State
  (s: GroupState.State, e: Event): GroupState.State
} = dual(2, (s: GroupState.State, e: Event): GroupState.State =>
  GroupState.guards.Decided(s) ? GroupState.Decided.make({ ...s, standing: Undone.make({ at: e.change }) }) : s
)
