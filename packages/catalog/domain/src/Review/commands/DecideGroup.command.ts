/**
 * One command of the review: the rejections only it returns, what its decision decides of it, and what it answers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { Group } from "../../Group/Group.aggregate.ts"
import * as GroupState from "../../Group/Group.state.ts"
import * as GroupDecided from "../../Group/events/GroupDecided.event.ts"
import { Import } from "../../Import/Import.aggregate.ts"
import {
  ConfirmedSince,
  ImportNotFound,
  MatchedSince,
  NoImportThere,
  NotOpen,
  NotPermitted,
  ReviewMovedOn
} from "../../Import/Import.rejection.ts"
import * as ImportState from "../../Import/Import.state.ts"
import * as GroupCounted from "../../Import/events/GroupCounted.event.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Label } from "../../values/Label.value.ts"
import { Patch } from "../../values/Patch.value.ts"
import { Rows } from "../../values/Rows.value.ts"
import { Size } from "../../values/Size.value.ts"
import { Step } from "../../values/Step.value.ts"
import { GroupPatches } from "../values/GroupPatches.value.ts"
import { GroupRows } from "../values/GroupRows.value.ts"

/**
 * **Details**
 *
 * A step decides one group, once.
 *
 * @category rejections
 * @since 0.0.0
 */
export class StepTaken extends Domain.Rejection(
  "StepTaken",
  {},
  { description: "A group was already decided under this step" }
) {}

/**
 * **Details**
 *
 * `seen`: the screen has received every change of the import up to this number. `opening`: how many times the import
 * had been confirmed when the act was made. `madeOn`: the import's matching it was made on. `rows` and `patch`: which
 * rows, and what the act does to each; `count`: how many rows that is.
 *
 * @category commands
 * @since 0.0.0
 */
export class Command extends Domain.Command(
  "DecideGroup",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      step: Step,
      opening: S.Int,
      seen: Change,
      madeOn: S.Int,
      patch: Patch.pipe(commandText(GroupPatches)),
      rows: Rows.pipe(commandText(GroupRows)),
      count: Size,
      label: Label,
      redoes: S.optional(Change).annotateKey({ description: "The undone change this act redoes" })
    },
    events: [GroupDecided.Event, GroupCounted.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, StepTaken, ConfirmedSince, ReviewMovedOn, MatchedSince],
    reply: {
      change: Change.pipe(
        S.annotateKey({ description: "The change that recorded the act, or 0 when nothing was recorded" })
      )
    }
  },
  { description: "Decide a group of rows as one act, from a screen that has every change of the import" }
) {}

/** The encoded DecideGroup command, including the optional Redo marker. */
export declare namespace Command {
  export interface Encoded {
    readonly _tag: "DecideGroup"
    readonly importId: string
    readonly step: string
    readonly opening: number
    readonly seen: number
    readonly madeOn: number
    readonly patch: string
    readonly rows: string
    readonly count: number
    readonly label: string
    readonly redoes?: number | undefined
  }
}

/** What the decision reads for `DecideGroup`: the import, and the group the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly group: Domain.Decision.Read<typeof Group>
}

/**
 * What `DecidingGroup` decides of `DecideGroup`: the events to record on the import and on the group, or a refusal.
 *
 * **Details**
 *
 * It refuses, in this order: a viewer (`NotPermitted`), an import never staged or another organization's
 * (`ImportNotFound`), an import that is not open (`NotOpen`), a step that has decided a group already (`StepTaken`), an act of another opening
 * (`ConfirmedSince`), a screen that has not received every change (`ReviewMovedOn`), and an older matching
 * (`MatchedSince`). Otherwise both events carry the import's next change number, and the group keeps the import's last
 * group in force as `under`.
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
    ReadonlyArray<Domain.Decision.Recorded<GroupDecided.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    ConfirmedSince | ImportNotFound | MatchedSince | NotOpen | NotPermitted | ReviewMovedOn | StepTaken,
    CurrentActor
  >
  (
    self: Reads,
    cmd: Command
  ): Effect.Effect<
    ReadonlyArray<Domain.Decision.Recorded<GroupDecided.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    ConfirmedSince | ImportNotFound | MatchedSince | NotOpen | NotPermitted | ReviewMovedOn | StepTaken,
    CurrentActor
  >
} = dual(
  2,
  Effect.fn("DecidingGroup.decide")(function* (
    { life, group }: Reads,
    cmd: Command
  ): Effect.fn.Return<
    ReadonlyArray<Domain.Decision.Recorded<GroupDecided.Event> | Domain.Decision.Recorded<GroupCounted.Event>>,
    ConfirmedSince | ImportNotFound | MatchedSince | NotOpen | NotPermitted | ReviewMovedOn | StepTaken,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    if (ImportState.guards.Unstaged(life.state) || actor.organizationId !== life.state.organizationId) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (!ImportState.guards.Open(life.state)) return yield* NotOpen.make({})
    if (!GroupState.guards.Untouched(group.state)) return yield* StepTaken.make({})
    if (cmd.opening !== life.state.confirms) return yield* ConfirmedSince.make({})
    if (cmd.seen !== life.state.changes) return yield* ReviewMovedOn.make({ last: life.state.changes })
    if (cmd.madeOn !== life.state.matching) return yield* MatchedSince.make({ matching: life.state.matching })
    const change = life.state.changes + 1
    const redoes = O.fromUndefinedOr(cmd.redoes)
    return [
      group.record(
        GroupDecided.Event.make({
          importId: cmd.importId,
          organizationId: life.state.organizationId,
          change,
          by: actor.memberId,
          step: cmd.step,
          patch: cmd.patch,
          rows: cmd.rows,
          count: cmd.count,
          madeOn: cmd.madeOn,
          label: cmd.label,
          under: life.state.topGroup
        })
      ),
      life.record(
        GroupCounted.Event.make({
          change,
          step: cmd.step,
          rows: cmd.count,
          label: cmd.label,
          by: actor.memberId,
          top: change,
          ...(O.isSome(redoes) ? { redoes: redoes.value } : {})
        })
      )
    ]
  })
)

/**
 * What `DecidingGroup` answers of `DecideGroup`, from what it recorded: the change the import counted, or 0 when it recorded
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
    events: ReadonlyArray<GroupDecided.Event | GroupCounted.Event>
  ): (states: { readonly life: ImportState.State; readonly group: GroupState.State }) => { readonly change: Change }
  (
    states: { readonly life: ImportState.State; readonly group: GroupState.State },
    events: ReadonlyArray<GroupDecided.Event | GroupCounted.Event>
  ): { readonly change: Change }
} = dual(
  2,
  (
    _: { readonly life: ImportState.State; readonly group: GroupState.State },
    events: ReadonlyArray<GroupDecided.Event | GroupCounted.Event>
  ): { readonly change: Change } => ({
    // 0 names no change, as everywhere in this model; the import's event names the change it counted.
    change: A.reduce(events, 0, (change, event) => (S.is(GroupCounted.Event)(event) ? event.change : change))
  })
)
