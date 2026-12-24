/**
 * One command of the review, what its decision decides of it and what it answers; it returns no rejection of its
 * own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../../Actor/Actor.context.ts"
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
import type * as ImportState from "../../Import/Import.state.ts"
import * as GroupCounted from "../../Import/events/GroupCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import { rejectionUnion } from "../../internal/rejectionUnion.ts"
import { ActStanding } from "../../values/ActStanding.value.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { UNDO_LABEL } from "../../values/Label.value.ts"
import { Step } from "../../values/Step.value.ts"
import type { ReviewRefusal } from "../Review.rejection.ts"
import { DecidedBeforeTheConfirm, GroupedAfter, NotYourStep, openReview } from "../Review.rejection.ts"
import { replyToGroup } from "../ReviewReply.rules.ts"

/**
 * Take back the sender's own act on a group of rows, while it is the last group in force
 *
 * **Details**
 *
 * `step` names the group; `undo` is the change that recorded it; `opening` is how many times the import had been
 * confirmed when the undo was made; `seen`: the screen has received every change of the import up to this number, as a
 * group's act says.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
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
  $I.named("UndoGroup", {
    description: "Take back the sender's own act on a group of rows, while it is the last group in force"
  })
) {
  /** The rejection schemas this command declares, checked together at its caller. */
  static readonly Rejection = rejectionUnion(this.rejects)
}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UndoGroup"
    readonly importId: ImportKey.Encoded
    readonly step: Step.Encoded
    readonly undo: Change.Encoded
    readonly opening: number
    readonly seen: Change.Encoded
  }
}

/** What the decision reads for `UndoGroup`: the import, and the group the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly group: Domain.Decision.Read<typeof Group>
}

/**
 * Decisions recorded by `UndoGroup`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<GroupUndone.Event> | Domain.Decision.Recorded<GroupCounted.Event>
>

/**
 * Refusals returned by `UndoGroup`.
 *
 * @category errors
 */
export type Refusal = ReviewRefusal | DecidedBeforeTheConfirm | GroupedAfter | NotYourStep | ReviewMovedOn

/**
 * The decided group an undo names, as its sender may take it back: of this import and this organization, the step
 * the undo names and still standing, and decided by the sender.
 */
const requireOwnGroup = Effect.fnUntraced(function* (act: {
  readonly group: GroupState.Decided
  readonly cmd: Command
  readonly actor: Actor
  readonly life: { readonly state: ImportState.Open }
}): Effect.fn.Return<void, ImportNotFound | NotYourStep> {
  const { group, cmd, actor, life } = act
  // A group instance belongs to one import of one organization, for good.
  if (group.importId !== cmd.importId || group.organizationId !== life.state.organizationId) {
    return yield* ImportNotFound.make({ reason: NoImportThere })
  }
  if (group.change !== cmd.undo || ActStanding.guards.Undone(group.standing)) {
    return yield* NotYourStep.make({ otherAuthor: false })
  }
  if (group.by !== actor.memberId) return yield* NotYourStep.make({ otherAuthor: true })
})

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
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Refuse undo for a group with no decision)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
   * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const groupId = "s-1"
   * const groupStream = `Group/${groupId}`
   * const group = { id: groupId, stream: groupStream, state: GroupState.Untouched.make({}), version: 0,
   *   record: <E>(event: E) => Decision.recorded(groupStream, event)
   * }
   * const command = Command.make({ importId, step: groupId, undo: 1, opening: 0, seen: 0 })
   * const after = decide(command)({ life, group }).pipe(Effect.flip, Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after._tag // => "NotYourStep"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Refuse undo for a group with no decision)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
   * import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const groupId = "s-1"
   * const groupStream = `Group/${groupId}`
   * const group = { id: groupId, stream: groupStream, state: GroupState.Untouched.make({}), version: 0,
   *   record: <E>(event: E) => Decision.recorded(groupStream, event)
   * }
   * const command = Command.make({ importId, step: groupId, undo: 1, opening: 0, seen: 0 })
   * const after = decide({ life, group }, command).pipe(Effect.flip, Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after._tag // => "NotYourStep"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("UndoingGroup.decide")(function* (
    { life: read, group }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const { actor, life } = yield* openReview(read)
    if (cmd.opening !== life.state.confirms) return yield* ConfirmedSince.make({})
    if (!GroupState.guards.Decided(group.state)) return yield* NotYourStep.make({ otherAuthor: false })
    yield* requireOwnGroup({ group: group.state, cmd, actor, life })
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
          top: group.state.under,
          redoes: O.none()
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
 * @category getters
 */
export const reply = replyToGroup
