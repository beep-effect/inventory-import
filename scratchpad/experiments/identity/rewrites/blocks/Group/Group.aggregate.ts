// Ported from packages/catalog/domain/src/Group/Group.aggregate.ts, its imports pointed at the package. One change: the block's last argument is
// `$I.named("Group", { description })` where it was `{ description }`. The name "Group" stays the literal it was: it
// is in every stream id (`Group/<importId>/<step>`), the Durable Object class `Catalog.GroupAggregate`, and the lock's
// keys `Catalog.Group.<rule>`.
/**
 * One act on a group of rows as its own instance: which rows, what it does to each, who made it and the number of the
 * change that recorded it. It is recorded whole or not at all, and never changes after; its undo records only when.
 * The group decides nothing alone: `DecidingGroup` and `UndoingGroup` record its events.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import * as GroupState from "../../../../../../packages/catalog/domain/src/Group/Group.state.ts"
import {
  ADecidedGroupStaysDecided,
  AGroupKeepsItsCount,
  AGroupKeepsItsMaker,
  AGroupKeepsItsNumber,
  AGroupKeepsItsPatch,
  AGroupKeepsItsRows,
  AGroupKeepsWhatWasUnderIt,
  AGroupNeverChangesImportOrOrganization,
  AGroupTakenBackStaysTakenBack
} from "../../../../../../packages/catalog/domain/src/Group/Group.transition.ts"
import * as GroupDecided from "./events/GroupDecided.event.ts"
import * as GroupUndone from "./events/GroupUndone.event.ts"

/**
 * **Details**
 *
 * A group has no command of its own, so the rules about who may change a group are rules of the two decisions that
 * record on it (`DecidingGroup` and `UndoingGroup`).
 *
 * @category aggregates
 * @since 0.0.0
 */
export class Group extends Domain.Aggregate(
  "Group",
  {
    id: S.String,
    state: GroupState.State,
    initial: GroupState.Untouched.make({}),
    transitions: {
      AGroupKeepsItsRows,
      AGroupKeepsItsCount,
      AGroupKeepsItsPatch,
      AGroupKeepsItsNumber,
      AGroupKeepsWhatWasUnderIt,
      AGroupKeepsItsMaker,
      ADecidedGroupStaysDecided,
      AGroupTakenBackStaysTakenBack,
      AGroupNeverChangesImportOrOrganization
    },
    events: [GroupDecided.Event, GroupUndone.Event],
    evolve: { GroupDecided: GroupDecided.evolve, GroupUndone: GroupUndone.evolve }
  },
  $I.named("Group", {
    description: "One act on a group of rows: its rows, what it does to each, whose it is, and when it was taken back"
  })
) {}
