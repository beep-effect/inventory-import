/**
 * One command of the review, what its decision decides of it and what it answers; it returns no rejection of its
 * own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { Group } from "../../Group/Group.aggregate.ts"
import * as GroupState from "../../Group/Group.state.ts"
import * as GroupUndone from "../../Group/events/GroupUndone.event.ts"
import { Import } from "../../Import/Import.aggregate.ts"
import {
  ConfirmedSince,
  ImportNotFound,
  NoImportThere,
  NotOpen,
  NotPermitted,
  ReviewMovedOn
} from "../../Import/Import.rejection.ts"
import * as ImportState from "../../Import/Import.state.ts"
import * as GroupCounted from "../../Import/events/GroupCounted.event.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { UNDO_LABEL } from "../../values/Label.value.ts"
import { Step } from "../../values/Step.value.ts"
import { DecidedBeforeTheConfirm, GroupedAfter, NotYourStep } from "../Review.rejection.ts"

/**
 * **Details**
 *
 * `step` names the group; `undo` is the change that recorded it; `opening` is how many times the import had been
 * confirmed when the undo was made; `seen`: the screen has received every change of the import up to this number, as a
 * group's act says.
 *
 * @category commands
 * @since 0.0.0
 */
export class Command extends Domain.Command(
  "UndoGroup",
  {
    middleware: [Session],
    input: { importId: ImportKey, step: Step, undo: Change, opening: S.Int, seen: Change },
    events: [GroupUndone.Event, GroupCounted.Event],
    rejects: [
      NotPermitted,
      ImportNotFound,
      NotOpen,
      ConfirmedSince,
      NotYourStep,
      DecidedBeforeTheConfirm,
      GroupedAfter,
      ReviewMovedOn
    ],
    reply: {
      change: Change.pipe(
        S.annotateKey({ description: "The change that recorded the undo, or 0 when nothing was recorded" })
      )
    }
  },
  { description: "Take back the sender's own act on a group of rows, while it is the last group in force" }
) {}

/** What the decision reads for `UndoGroup`: the import, and the group the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly group: Domain.Decision.Read<typeof Group>
}

/**
 * What `UndoingGroup` decides of `UndoGroup`: the events to record on the import and on the group, or a refusal.
 *
 * **Details**
 *
 * It refuses a viewer (`NotPermitted`), an import never staged or another organization's (`ImportNotFound`), an
 * import that is not open (`NotOpen`), an undo of another opening (`ConfirmedSince`), and a group of another import
 * (`ImportNotFound`). It refuses a group
 * that is not decided, is not the sender's, was not recorded by `undo`, or was taken back already (`NotYourStep`),
 * one a standing confirm wrote (`DecidedBeforeTheConfirm`), one under a later group in force (`GroupedAfter`), and a
 * screen that has not received every change (`ReviewMovedOn`). Otherwise the import's event names the group that was
 * under this one as the last in force.
 *
 * @category behavior
 * @since 0.0.0
 */
export const decide: {
  (
    cmd: Command
  ): (
    self: Reads
  ) => Effect.Effect<
    ReadonlyArray<Domain.Decision.Recorded<GroupUndone.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    | ConfirmedSince
    | DecidedBeforeTheConfirm
    | GroupedAfter
    | ImportNotFound
    | NotOpen
    | NotPermitted
    | NotYourStep
    | ReviewMovedOn,
    CurrentActor
  >
  (
    self: Reads,
    cmd: Command
  ): Effect.Effect<
    ReadonlyArray<Domain.Decision.Recorded<GroupUndone.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    | ConfirmedSince
    | DecidedBeforeTheConfirm
    | GroupedAfter
    | ImportNotFound
    | NotOpen
    | NotPermitted
    | NotYourStep
    | ReviewMovedOn,
    CurrentActor
  >
} = dual(
  2,
  Effect.fn("UndoingGroup.decide")(function* (
    { life, group }: Reads,
    cmd: Command
  ): Effect.fn.Return<
    ReadonlyArray<Domain.Decision.Recorded<GroupUndone.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    | ConfirmedSince
    | DecidedBeforeTheConfirm
    | GroupedAfter
    | ImportNotFound
    | NotOpen
    | NotPermitted
    | NotYourStep
    | ReviewMovedOn,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (ImportState.guards.Unstaged(life.state) || actor.organizationId !== life.state.organizationId) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (!ImportState.guards.Open(life.state)) return yield* NotOpen.make({})
    if (cmd.opening !== life.state.confirms) return yield* ConfirmedSince.make({})
    if (!GroupState.guards.Decided(group.state)) return yield* NotYourStep.make({})
    // A group instance belongs to one import of one organization, for good.
    if (group.state.importId !== cmd.importId || group.state.organizationId !== life.state.organizationId) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (group.state.by !== actor.memberId || group.state.change !== cmd.undo || group.state.undoneAt !== 0) {
      return yield* NotYourStep.make({})
    }
    // What a standing confirm wrote is taken back with the import, not here.
    if (group.state.change <= life.state.confirmedAt) return yield* DecidedBeforeTheConfirm.make({})
    // A later group is still in force: what that one did was drawn on a screen that had this one. Once it is taken
    // back, this one is the last in force again.
    if (group.state.change !== life.state.topGroup) return yield* GroupedAfter.make({ last: life.state.topGroup })
    // The sender's screen has not received every change. The model keeps no reading of a group's rows, so it cannot
    // say whether what landed since is on one of them: a row another person decided since keeps that whole decision
    // when the group goes, and the sender would learn it only after. Refused with the import's last change and
    // held, as a group's act is; taken once the screen has it.
    if (cmd.seen !== life.state.changes) return yield* ReviewMovedOn.make({ last: life.state.changes })
    const change = life.state.changes + 1
    return [
      group.record(GroupUndone.Event.make({ change })),
      life.record(
        GroupCounted.Event.make({
          change,
          step: cmd.step,
          rows: group.state.count,
          label: UNDO_LABEL,
          by: actor.memberId,
          top: group.state.under
        })
      )
    ]
  })
)

/**
 * What `UndoingGroup` answers of `UndoGroup`, from what it recorded: the change the import counted, or 0 when it recorded
 * nothing.
 *
 * **Details**
 *
 * A client's receipt holds no events, and names every instance the decision read whether or not it recorded on it,
 * so this is the one place a sender reads that nothing was recorded.
 *
 * @category behavior
 * @since 0.0.0
 */
export const reply: {
  (
    events: ReadonlyArray<GroupUndone.Event | GroupCounted.Event>
  ): (states: { readonly life: ImportState.State; readonly group: GroupState.State }) => { readonly change: Change }
  (
    states: { readonly life: ImportState.State; readonly group: GroupState.State },
    events: ReadonlyArray<GroupUndone.Event | GroupCounted.Event>
  ): { readonly change: Change }
} = dual(
  2,
  (
    _: { readonly life: ImportState.State; readonly group: GroupState.State },
    events: ReadonlyArray<GroupUndone.Event | GroupCounted.Event>
  ): { readonly change: Change } => ({
    // 0 names no change, as everywhere in this model; the import's event names the change it counted.
    change: A.reduce(events, 0, (change, event) => (S.is(GroupCounted.Event)(event) ? event.change : change))
  })
)
