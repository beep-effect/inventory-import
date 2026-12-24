/**
 * One command of the review: the rejections only it returns, what its decision decides of it, and what it answers.
 *
 * @packageDocumentation
 */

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
  NotOpen,
  NotPermitted,
  ReviewMovedOn
} from "../../Import/Import.rejection.ts"
import * as GroupCounted from "../../Import/events/GroupCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import { rejectionUnion } from "../../internal/rejectionUnion.ts"
import { Change, RedoneChange } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Label } from "../../values/Label.value.ts"
import { Patch } from "../../values/Patch.value.ts"
import { Rows } from "../../values/Rows.value.ts"
import { Size } from "../../values/Size.value.ts"
import { Step } from "../../values/Step.value.ts"
import type { ReviewRefusal } from "../Review.rejection.ts"
import { openReview } from "../Review.rejection.ts"
import { replyToGroup } from "../ReviewReply.rules.ts"
import { ActionNoticeText, actionNoticeField } from "../values/ActionNotice.value.ts"
import { GroupPatches } from "../values/GroupPatches.value.ts"
import { GroupRows } from "../values/GroupRows.value.ts"

/**
 * A group was already decided under this step
 *
 * **Details**
 *
 * A step decides one group, once.
 *
 * @category errors
 */
export class StepTaken extends Domain.Rejection(
  "StepTaken",
  {},
  $I.named("StepTaken", { description: "A group was already decided under this step" })
) {}

/**
 * Decide a group of rows as one act, from a screen that has every change of the import
 *
 * **Details**
 *
 * `seen`: the screen has received every change of the import up to this number. `opening`: how many times the import
 * had been confirmed when the act was made. `madeOn`: the import's matching it was made on. `rows` and `patch`: which
 * rows, and what the act does to each; `count`: how many rows that is.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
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
      notice: actionNoticeField,
      redoes: RedoneChange
    },
    events: [GroupDecided.Event, GroupCounted.Event],
    rejects: [NotPermitted, ImportNotFound, NotOpen, StepTaken, ConfirmedSince, ReviewMovedOn, MatchedSince],
    reply: {
      change: Change.pipe(
        S.annotateKey({ description: "The change that recorded the act, or 0 when nothing was recorded" })
      )
    }
  },
  $I.named("DecideGroup", {
    description: "Decide a group of rows as one act, from a screen that has every change of the import"
  })
) {
  /** The rejection schemas this command declares, checked together at its caller. */
  static readonly Rejection = rejectionUnion(this.rejects)

  static readonly is = S.is(this)
}

export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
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
    readonly notice?: ActionNoticeText.Encoded
    readonly redoes?: number | undefined
  }
}

/** What the decision reads for `DecideGroup`: the import, and the group the command names. */
type Reads = {
  readonly life: Domain.Decision.Read<typeof Import>
  readonly group: Domain.Decision.Read<typeof Group>
}

/**
 * Decisions recorded by `DecideGroup`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<GroupDecided.Event> | Domain.Decision.Recorded<GroupCounted.Event>
>

/**
 * Refusals returned by `DecideGroup`.
 *
 * @category errors
 */
export type Refusal = ReviewRefusal | MatchedSince | ReviewMovedOn | StepTaken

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
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record both the group decision and the import change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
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
   * const command = Command.make({ importId, step: groupId, opening: 0, seen: 0, madeOn: 0, patch: '{"brand":"Acme"}', rows: '["row-2","row-3"]', count: 2, label: "Fill brand" })
   * const after = decide(command)({ life, group }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.event._tag // => "GroupDecided"
   * after[1]?.event._tag // => "GroupCounted"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record both the group decision and the import change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { Command, decide } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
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
   * const command = Command.make({ importId, step: groupId, opening: 0, seen: 0, madeOn: 0, patch: '{"brand":"Acme"}', rows: '["row-2","row-3"]', count: 2, label: "Fill brand" })
   * const after = decide({ life, group }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.event._tag // => "GroupDecided"
   * after[1]?.event._tag // => "GroupCounted"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("DecidingGroup.decide")(function* (
    { life: read, group }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const { actor, life } = yield* openReview(read)
    if (!GroupState.guards.Untouched(group.state)) return yield* StepTaken.make({})
    if (cmd.opening !== life.state.confirms) return yield* ConfirmedSince.make({})
    if (cmd.seen !== life.state.changes) return yield* ReviewMovedOn.make({ last: life.state.changes })
    if (cmd.madeOn !== life.state.matching) return yield* MatchedSince.make({ matching: life.state.matching })
    const change = life.state.changes + 1
    return [
      group.record(
        GroupDecided.Event.make({
          importId: cmd.importId,
          organizationId: life.state.organizationId,
          change,
          by: actor.memberId,
          byName: O.some(actor.name),
          step: cmd.step,
          patch: cmd.patch,
          rows: cmd.rows,
          count: cmd.count,
          madeOn: cmd.madeOn,
          label: cmd.label,
          notice: cmd.notice,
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
          redoes: cmd.redoes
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
 * @category getters
 */
export const reply = replyToGroup
