import { expect, it } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as GroupUndone from "@inventory/catalog-domain/Group/events/GroupUndone.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { GroupedAfter, GroupedSince, NotYourStep, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import {
  firstDecisions,
  itemsOfRow,
  noHistory,
  recheckRow,
  review,
  ruleFixes
} from "@inventory/catalog-domain/Review/Review.rules"
import * as ReviewFold from "@inventory/catalog-domain/Review/ReviewFold.rules"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { DecidedSince, NoLongerThere, PutBackSince } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Part } from "@inventory/catalog-domain/Review/values/Part.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"
import { NO_DECISION } from "@inventory/catalog-domain/Row/Row.state"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { ActStandingFromUndoneAt } from "@inventory/catalog-domain/values/ActStanding.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { Level, noLevel, seal } from "@inventory/catalog-domain/values/Level.value"
import {
  storedChoice,
  toRegionDecisions,
  toRegionProblem,
  toRegionRows,
  toServerDecisions
} from "@inventory/catalog-web/ImportReview"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { act, changedOf } from "@inventory/review/Draft/Act.rules"
import { appliedGroups } from "@inventory/review/Draft/Counts.rules"
import { saved } from "@inventory/review/Draft/DraftStart.rules"
import { columnFor } from "@inventory/review/Draft/DraftWords.rules"
import { waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { isTypedMark } from "@inventory/review/Draft/values/CellMark.value"
// The review's model holds no "what a row's decision is now": a row's own instance holds only its own acts, and an act
// on a group of rows is one instance of its own. What a row reads as is a fold, written here: the row's own decision,
// then the patch of every group in force that names it and came after that decision, oldest first. A group's two
// texts are its rows split by the exact patch each row got: `patch` is the list of distinct patches as JSON, `rows`
// the list of row ids that got each one, in the same order. The sentence this file makes true, and must not break:
// reading a row through its groups equals today's `act` only when a group's rows are split by exactly what each got.
// The screen's presses are sent as the model's commands (a group act is one DecideGroup.Command, an undo of it one UndoGroup.Command,
// a redo a new act naming the undone unit's own rows and patches) to the real model in memory, under `Story`, whose
// instances are read back and folded.
import type { DecisionFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { isLeftOut } from "@inventory/review/Draft/values/RowPlace.value"
import type { RowView } from "@inventory/review/Draft/values/RowView.value"
import { openProblem } from "@inventory/review/Draft/values/RowView.value"
import type { UndoStep } from "@inventory/review/Draft/values/UndoStep.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { Why } from "@inventory/review/Region/values/Why.value"

import { sample, stage } from "./support/files.ts"
import { modelWorld } from "./support/modelWorld.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

// ---------------------------------------------------------------------------------------------------------------
// What a group act does to one row, and the fold
// ---------------------------------------------------------------------------------------------------------------

// The patch, a group's two texts and the fold itself are the model's (`@inventory/catalog-domain/ReviewFold`), on the
// contract's `RowDecision`. This file holds the screen's decisions as the region does (`ReviewDecision`), so each call
// crosses with the two functions the Review step crosses with (`toServerDecisions`, `toRegionDecisions`), and two
// decisions are the same when the server holds them as the same: a decision holds a field once, as accepted or as
// undone, where the region can list a field under both.
type GroupUnit = ReviewFold.GroupUnit
const { GroupUnit } = ReviewFold
const samePatch = S.toEquivalence(Patch)

const undecided = ReviewDecision.make({})
const sameStored = S.toEquivalence(RowDecision)

/** One decision as the server holds it. */
const toServer = (decision: ReviewDecision): RowDecision =>
  O.getOrThrow(R.get(toServerDecisions({ row: decision }), "row"))
/** One decision as the region holds it. */
const toRegion = (decision: RowDecision): ReviewDecision =>
  O.getOrThrow(R.get(toRegionDecisions({ row: decision }), "row"))
const sameDecision: {
  (other: ReviewDecision): (one: ReviewDecision) => boolean
  (one: ReviewDecision, other: ReviewDecision): boolean
} = dual(2, (one: ReviewDecision, other: ReviewDecision): boolean => sameStored(toServer(one), toServer(other)))

/** A value typed in a column, as the model's patch: the answer for a stored item is a patch of its own. */
const typedIn: {
  (value: string): (column: string) => Patch
  (column: string, value: string): Patch
} = dual(2, (column: string, value: string): Patch =>
  column === storedChoice && (value === "keep" || value === "replace")
    ? Patch.cases.stored.make({ kind: "stored", choice: value })
    : Patch.cases.edit.make({ kind: "edit", column, value })
)

/** Every staged row starts with no undo recorded; a taken undo replaces both fields together. */
class LastUndo extends S.Opaque<LastUndo, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Natural.pipe(
      S.annotateKey({ description: "Change undone, zero before any undo" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    by: S.String.pipe(
      S.annotateKey({ description: "Author of the undo, empty before any undo" }),
      S.withConstructorDefault(Effect.succeed(""))
    )
  }).annotate({ description: "A staged row's complete last-undo comparison" })
) {}

/** One patch on a row's decision, as the model lays it. */
const applyPatch: {
  (patch: Patch): (before: O.Option<ReviewDecision>) => ReviewDecision
  (before: O.Option<ReviewDecision>, patch: Patch): ReviewDecision
} = dual(2, (before: O.Option<ReviewDecision>, patch: Patch): ReviewDecision =>
  toRegion(ReviewFold.applyPatch(O.map(before, toServer), patch))
)

/** A decision equal to another, a row with none counting as one that says nothing. */
const holdsAlready: {
  (after: ReviewDecision): (before: O.Option<ReviewDecision>) => boolean
  (before: O.Option<ReviewDecision>, after: ReviewDecision): boolean
} = dual(2, (before: O.Option<ReviewDecision>, after: ReviewDecision): boolean =>
  O.match(before, { onNone: () => ReviewDecision.isEmpty(after), onSome: (d) => sameDecision(d, after) })
)

/** A row's own decision, as the region holds it, and the change that recorded it. */
interface Own {
  readonly change: number
  readonly decision: ReviewDecision
}
/** The model's instances as a screen holds them: each decided row's own decision, and every group act. */
interface Instances {
  readonly own: Readonly<Record<string, Own>>
  readonly groups: ReadonlyArray<GroupUnit>
}
/** The same instances as the model's fold takes them. */
const asModel = (instances: Instances): ReviewFold.Instances =>
  ReviewFold.Instances.make({
    own: R.map(instances.own, (own) => ({ change: own.change, decision: toServer(own.decision) })),
    groups: instances.groups
  })

/** What one row reads as, by the model's fold. */
const foldRow: {
  (row: string): (instances: Instances) => O.Option<ReviewDecision>
  (instances: Instances, row: string): O.Option<ReviewDecision>
} = dual(2, (instances: Instances, row: string): O.Option<ReviewDecision> =>
  O.map(ReviewFold.foldRow(asModel(instances), row), toRegion)
)

/** A group in force over the row came after its own decision: the row is not as its own instance has it. */
const coveredIn: {
  (row: string): (instances: Instances) => boolean
  (instances: Instances, row: string): boolean
} = dual(2, (instances: Instances, row: string): boolean => ReviewFold.coveredIn(asModel(instances), row))

/** Every row's decision, read through its groups by the model's fold. */
const fold = (instances: Instances): Readonly<Record<string, ReviewDecision>> =>
  toRegionDecisions(ReviewFold.fold(asModel(instances)))

// ---------------------------------------------------------------------------------------------------------------
// The translation of a press
// ---------------------------------------------------------------------------------------------------------------

/** One row a press wrote, and its patch. */
interface Written {
  readonly row: string
  readonly patch: Patch
}
/** What one press wrote: the rows in the order it wrote them. */
type Unit = ReadonlyArray<Written>

/**
 * The rows a press writes and the patch each gets, worked out on the screen as `act` works it out. The property
 * checks it against `act` at every press, so a difference is a failure and not a guess.
 */
const patchesFor = (input: {
  readonly views: ReadonlyArray<RowView>
  readonly decisions: HashMap.HashMap<string, ReviewDecision>
  readonly action: Action
}): Unit => {
  const byId = R.fromEntries(A.map(input.views, (view) => [view.row.id, view] as const))
  const decisionOf = (row: string): O.Option<ReviewDecision> => HashMap.get(input.decisions, row)
  const accept = (view: RowView): O.Option<Patch> =>
    O.map(
      O.flatMap(
        O.liftPredicate(view, (view) => view.status === "needs"),
        (view) => O.flatMap(openProblem(view), (problem) => Problem.fixOf(problem))
      ),
      (fix) =>
        Patch.cases.accept.make({
          kind: "accept",
          column: fix.column,
          lift: A.some(view.row.applied, (applied) => applied.column === fix.column)
        })
    )
  const each: {
    (patchOf: (view: RowView) => O.Option<Patch>): (rows: ReadonlyArray<string>) => Unit
    (rows: ReadonlyArray<string>, patchOf: (view: RowView) => O.Option<Patch>): Unit
  } = dual(2, (rows: ReadonlyArray<string>, patchOf: (view: RowView) => O.Option<Patch>): Unit =>
    A.getSomes(A.map(rows, (row) => O.map(O.flatMap(R.get(byId, row), patchOf), (patch): Written => ({ row, patch }))))
  )
  const groupRows = (group: {
    readonly rowIds: ReadonlyArray<string>
    readonly except: ReadonlyArray<string> | undefined
  }) =>
    A.filter(group.rowIds, (row) => !O.exists(O.fromUndefinedOr(group.except), (excluded) => A.contains(excluded, row)))
  const waiting = waitingGroups({ kind: O.none(), views: input.views })
  const leaving = Patch.cases.leaveOut.make({ kind: "leaveOut" })
  const candidates = Action.match(input.action, {
    undo: (): Unit => A.empty(),
    redo: (): Unit => A.empty(),
    accept: ({ rowIds }) => each(rowIds, accept),
    acceptGroup: ({ groupId, except }) =>
      O.match(
        A.findFirst(waiting, (group) => group.id === groupId),
        {
          onNone: A.empty,
          onSome: (group) => each(groupRows({ rowIds: group.rowIds, except }), accept)
        }
      ),
    chooseGroup: ({ groupId, value, except }) =>
      O.match(
        A.findFirst(waiting, (group) => group.id === groupId),
        {
          onNone: A.empty,
          onSome: (group) =>
            each(groupRows({ rowIds: group.rowIds, except }), (view) => {
              const fix = O.flatMap(openProblem(view), (problem) => Problem.fixOf(problem))
              if (O.exists(fix, (fix) => value === fix.to)) return accept(view)
              const column = O.match(fix, { onNone: () => group.column, onSome: (fix) => columnFor(fix, value) })
              return O.some(typedIn(column, value))
            })
        }
      ),
    keep: ({ rowId }) =>
      each([rowId], (view) =>
        view.status === "needs"
          ? O.map(
              O.flatMap(openProblem(view), (problem) => problem.rivals),
              () => Patch.cases.keep.make({ kind: "keep" })
            )
          : O.none()
      ),
    leaveOut: ({ rowIds }) =>
      each(rowIds, (view) =>
        O.liftPredicate(leaving, () => view.status !== "out" && view.status !== "stored" && view.status !== "cannot")
      ),
    putBack: ({ rowId }) =>
      O.toArray(
        O.map(
          O.filter(decisionOf(rowId), (decision) => isLeftOut(decision.place)),
          () => ({
            row: rowId,
            patch: Patch.cases.putBack.make({ kind: "putBack" })
          })
        )
      ),
    edit: ({ rowId, column, value }) =>
      each([rowId], (view) =>
        view.status === "stored" || view.status === "cannot" ? O.none() : O.some(typedIn(column, value))
      ),
    revert: ({ rowId, column }) =>
      each([rowId], (view) =>
        O.map(
          O.filter(R.get(view.marks, column), (mark) => !isTypedMark(mark) && view.status !== "stored"),
          () => Patch.cases.revert.make({ kind: "revert", column })
        )
      ),
    revertGroup: ({ groupId }) =>
      O.match(
        A.findFirst(appliedGroups(input.views), (group) => group.id === groupId),
        {
          onNone: A.empty,
          onSome: (group) =>
            A.map(group.rowIds, (row) => ({
              row,
              patch: Patch.cases.revert.make({ kind: "revert", column: group.column })
            }))
        }
      )
  })
  const order = A.dedupe(A.map(candidates, (entry) => entry.row))
  const patches = R.fromEntries(A.map(candidates, ({ row, patch }) => [row, patch] as const))
  return A.getSomes(A.map(order, (row) => O.map(R.get(patches, row), (patch): Written => ({ row, patch }))))
}

/** Recorded as one group act: the group presses always; accept and leave out when they change several rows. */
const isGroupAct: {
  (rows: number): (action: Action) => boolean
  (action: Action, rows: number): boolean
} = dual(2, (action: Action, rows: number): boolean =>
  Action.match(action, {
    acceptGroup: () => true,
    chooseGroup: () => true,
    revertGroup: () => true,
    accept: () => rows > 1,
    leaveOut: () => rows > 1,
    keep: () => false,
    putBack: () => false,
    edit: () => false,
    revert: () => false,
    undo: () => false,
    redo: () => false
  })
)

/** The written rows split by the exact patch each got. */
const partsOf = (unit: Unit): ReadonlyArray<Part> =>
  A.reduce(unit, A.empty<Part>(), (parts, written) =>
    O.match(
      A.findFirstIndex(parts, (part) => samePatch(part.patch, written.patch)),
      {
        onNone: () => A.append(parts, Part.make({ patch: written.patch, rows: [written.row] })),
        onSome: (at) =>
          A.map(parts, (part, index) =>
            index === at ? Part.make({ ...part, rows: A.append(part.rows, written.row) }) : part
          )
      }
    )
  )

// ---------------------------------------------------------------------------------------------------------------
// The model, as a live screen holds it: every change it received, sent as commands and read back
// ---------------------------------------------------------------------------------------------------------------

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const life = Import.ref(importId)
/**
 * The fold reads no view. The model's one guarded read still needs its member record to be hosted, so it is given one
 * that holds nobody and answers no session: nothing here asks it.
 */
const NobodyAsked = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
    function* (): Effect.fn.Return<never, NotSignedIn> {
      return yield* NotSignedIn.make({ reason: "The fold reads no session." })
    }
  )
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (): Effect.fn.Return<O.Option<never>, never> {
      return yield* Effect.succeedNone
    }
  )
  return SessionLookup.of({ verdictOf, memberNow })
})
const story = Story.make(Catalog, {
  layer: CatalogHandlers.pipe(
    Layer.provide(NobodyAsked),
    Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
    Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
    Layer.provide(draftRowsMemory)
  )
})
type Step = Parameters<typeof story>[number]
const dana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "mem_dana",
  name: "Mem_dana",
  role: "editor",
  agent: O.none()
})
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "mem_ana",
  name: "Mem_ana",
  role: "editor",
  agent: O.none()
})

/** Every decided row's decision as the text the model holds: the flags the contract's `RowDecision` is stored as. */
const Texts = S.Record(S.String, S.fromJsonString(RowDecision))
const Flags = S.fromJsonString(RowDecision)
const textsOf = (decisions: SavedDecisions): Effect.Effect<Readonly<Record<string, string>>> =>
  Effect.orDie(S.encodeEffect(Texts)(decisions))
/** Both sides of one independent-oracle comparison; an unwritten decision is the existing empty decision text. */
class ComparedRow extends S.Opaque<ComparedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    row: S.String.annotateKey({ description: "Row compared between the model fold and the reference reducer" }),
    folded: S.String.pipe(
      S.annotateKey({ description: "Model fold's stored flags, initially no decision" }),
      S.withConstructorDefault(Effect.succeed(NO_DECISION))
    ),
    expected: S.String.pipe(
      S.annotateKey({ description: "Reference reducer's stored flags, initially no decision" }),
      S.withConstructorDefault(Effect.succeed(NO_DECISION))
    )
  }).annotate({ description: "A complete comparison of one row's independent decision texts" })
) {}
/** The region's decisions as the texts the server is sent. */
const regionTexts = (decisions: Readonly<Record<string, ReviewDecision>>) => textsOf(toServerDecisions(decisions))

/** What a press sent: nothing, one row's act, or one group act. */
const Sent = S.TaggedUnion({
  Nothing: {},
  RowAct: { row: S.String, change: S.Int },
  GroupAct: { step: S.String, change: S.Int }
}).annotate({ identifier: "Sent", description: "What a model press sent to the server" })
type Sent = typeof Sent.Type

/** What an undo sent came to: taken, or refused with one of the two rejections a live screen can meet. */
const Undid = LiteralKit(["taken", "GroupedAfter", "NotYourStep"])
type Undid = typeof Undid.Type

/** A level of a row's own history, as the screen received it, with the decision it is. */
interface Held {
  readonly level: Level
  readonly decision: ReviewDecision
}
/** A group act as the screen received it. */
interface KnownGroup extends GroupUnit {
  readonly step: string
  readonly by: string
  readonly under: number
  readonly count: number
}
interface Sending {
  readonly actor: Actor
  readonly command: DecideRow.Command | UndoRowStep.Command | DecideGroup.Command | UndoGroup.Command
}

/** The instances as read back after one press, before they are decoded. */
interface Reading {
  readonly change: number
  readonly rows: Readonly<Record<string, RowState.State>>
  readonly groups: Readonly<Record<string, GroupState.State>>
}

/**
 * What a screen says it has received when it sends a press: the import's last act on a group, how many changes the
 * import has, the change of each row's top decision, and the change each row's last undo took back.
 */
interface Seen {
  readonly lastGroup: number
  readonly changes: number
  readonly tops: Readonly<Record<string, number>>
  readonly undone: Readonly<Record<string, number>>
  /** Each row's own decisions and the groups, as that screen holds them: what it says of a row is read from these. */
  readonly own: Readonly<Record<string, ReadonlyArray<Held>>>
  readonly groups: ReadonlyArray<KnownGroup>
}
/**
 * Where a press is sent from: a screen that has every change; one that has all but the other person's last act
 * ("behindOne"); or one that has none of the other person's acts since its own presser's last change ("behindAll").
 */
const Screen = LiteralKit(["live", "behindOne", "behindAll"])
type Screen = typeof Screen.Type
/** What the model answers a press from a screen that is behind: one of its refusals, or "no change". */
const BehindAnswer = LiteralKit([
  "GroupedSince",
  "DecidedSince",
  "PutBackSince",
  "NoLongerThere",
  "UndoneSince",
  "ReviewMovedOn",
  "NotYourStep",
  "NoChange"
])
type BehindAnswer = typeof BehindAnswer.Type

const levelOf = (input: {
  readonly change: number
  readonly by: string
  readonly step: string
  readonly flags: string
}) =>
  Level.make({
    change: input.change,
    by: input.by,
    step: input.step,
    flags: input.flags,
    madeOn: 0,
    label: "act",
    bySize: input.by.length,
    stepSize: input.step.length,
    flagsSize: input.flags.length,
    labelSize: "act".length
  })
/** Everything below the level under a row's decision, sealed as the row seals it: the oldest first. */
const sealed = (levels: ReadonlyArray<Level>): string => A.reduce(levels, "", (below, level) => seal({ level, below }))

/**
 * The model as a live screen holds it. Each command is written with the events the model must record for it, worked
 * out from what the screen received (a story fails on any other event and on a rejection), and after each press the
 * instances it touched are read back from the model itself: the fold reads those, never this bookkeeping.
 */
const modelSide = (input: { readonly rows: number; readonly rowIds: ReadonlyArray<string>; readonly first: Actor }) => {
  const steps: Array<Step> = [
    Story.given(
      life,
      ImportStaged.Event.make({
        organizationId: input.first.organizationId,
        fileName: "items.csv",
        rows: input.rows,
        columns: "by heading",
        by: input.first.memberId
      })
    ),
    Story.provide(CurrentActor, input.first)
  ]
  let acting = input.first
  const pressed: Array<ReadonlyArray<Sending>> = []
  let pressing: Array<Sending> = []
  const when = (command: Sending["command"]) => {
    pressing.push({ actor: acting, command })
    return Story.when(command)
  }
  let changes = 0
  let lastGroup = 0
  let topGroup = 0
  let own: Readonly<Record<string, ReadonlyArray<Held>>> = R.fromEntries(
    A.map(input.rowIds, (row) => [row, A.empty<Held>()])
  )
  let groups: ReadonlyArray<KnownGroup> = []
  let touchedRows: ReadonlyArray<string> = []
  let touchedGroups: ReadonlyArray<string> = []
  let readRows: Readonly<Record<string, RowState.State>> = {}
  let readGroups: Readonly<Record<string, GroupState.State>> = {}
  // Group undos taken while a row the group names holds a row act made after the group (N1), and row undos taken on a
  // row three or more decisions deep, which bring a sealed level back.
  let behindRowActs = 0
  let sealedUndos = 0
  // Row undos refused because a group in force covers the row since the decision, and row acts the model answered
  // "no change" (nothing recorded) from a screen that had every change.
  let rowGroupedAfter = 0
  let noChange = 0
  let noChangeCovered = 0
  // Presses from a screen that is behind, by the command and what the model answered; group undos sent from one.
  // Every observed refusal category starts at zero before the first press.
  let behindAnswers: Readonly<Record<string, number>> = {
    "DecideRow GroupedSince": 0,
    "DecideRow DecidedSince": 0,
    "DecideRow PutBackSince": 0,
    "DecideRow NoLongerThere": 0,
    "DecideRow NoChange": 0,
    "DecideRow UndoneSince": 0,
    "UndoRowStep GroupedSince": 0,
    "UndoRowStep NotYourStep": 0,
    "UndoRowStep UndoneSince": 0,
    "DecideGroup ReviewMovedOn": 0,
    "UndoGroup ReviewMovedOn": 0
  }
  // Row acts from a screen behind whose word on the row being covered differs from what a live screen would say.
  let behindCoveredOtherwise = 0
  let behindGroupUndos = 0
  // Each row's last undo taken: the change it took back and whose undo it was.
  let undoneOf: Readonly<Record<string, LastUndo>> = R.fromEntries(
    A.map(input.rowIds, (row) => [row, LastUndo.make({})])
  )
  const lastUndo = (row: string): LastUndo => {
    const undone = undoneOf[row]
    assertDefined(undone)
    return undone
  }
  // Before each recorded change: whose it is, and what a screen that has not received it says it saw.
  const history: Array<{ readonly by: string; readonly before: Seen }> = []
  // Press sequences the bookkeeping cannot foresee the model's answer to: a failure, not a guess.
  const odd: Array<string> = []
  const readings: Array<Reading> = []
  const stackOf = (row: string): ReadonlyArray<Held> => O.match(R.get(own, row), { onNone: A.empty, onSome: identity })
  const topOf = (stack: ReadonlyArray<Held>): number =>
    O.match(A.last(stack), { onNone: () => 0, onSome: (held) => held.level.change })
  const undoneChange = (row: string): number => lastUndo(row).change
  /** Called just before a change is recorded: the screen that will not have it yet saw what is there now. */
  const recording = (actor: Actor): void => {
    history.push({
      by: actor.memberId,
      before: {
        lastGroup,
        changes,
        tops: R.map(own, topOf),
        undone: R.fromEntries(A.map(input.rowIds, (row) => [row, undoneChange(row)])),
        own,
        groups
      }
    })
  }
  /**
   * What a screen that is behind says it saw: the bookkeeping as it was before the other person's last act
   * ("behindOne"), or before the first of the other person's acts since the presser's own last change ("behindAll").
   * Either holds only while the import's last change is the other person's: a screen is never behind its own act.
   */
  const staleFor: {
    (screen: Screen): (actor: Actor) => O.Option<Seen>
    (actor: Actor, screen: Screen): O.Option<Seen>
  } = dual(2, (actor: Actor, screen: Screen): O.Option<Seen> => {
    if (Screen.is.live(screen)) return O.none()
    const since = A.takeWhile(A.reverse(history), (entry) => entry.by !== actor.memberId)
    return O.map(Screen.is.behindOne(screen) ? A.head(since) : A.last(since), (entry) => entry.before)
  })
  const heldBack: {
    (answer: BehindAnswer): (command: string) => void
    (command: string, answer: BehindAnswer): void
  } = dual(2, (command: string, answer: BehindAnswer): void => {
    const key = `${command} ${answer}`
    const count = R.get(behindAnswers, key)
    assertTrue(O.isSome(count), `the observed answer category is initialized: ${key}`)
    behindAnswers = R.set(behindAnswers, key, count.value + 1)
  })
  const as = (actor: Actor): void => {
    if (actor.memberId === acting.memberId) return
    steps.push(Story.provide(CurrentActor, actor))
    acting = actor
  }
  /** The instances a screen holds: each row's top decision, and the groups. */
  const instancesOf = (held: {
    readonly own: Readonly<Record<string, ReadonlyArray<Held>>>
    readonly groups: ReadonlyArray<KnownGroup>
  }): Instances => ({
    own: R.fromEntries(
      A.getSomes(
        A.map(R.toEntries(held.own), ([row, stack]) =>
          O.map(A.last(stack), (top) => [row, { change: top.level.change, decision: top.decision }] as const)
        )
      )
    ),
    groups: held.groups
  })
  const known = (): Instances => instancesOf({ own, groups })

  /**
   * What the model answers a row's act from what its command says the screen saw, in `Deciding`'s order of checks:
   * a refusal with its payload, "no change", or taken.
   */
  const behindRow = (input: {
    readonly top: O.Option<Held>
    readonly covered: boolean
    readonly asItReads: boolean
    readonly flags: string
    readonly seen: { readonly sawGroup: number; readonly saw: number; readonly sawUndone: number }
    readonly row: string
  }): { readonly name: BehindAnswer | "Taken"; readonly step: O.Option<Step> } => {
    const { top, covered, flags, seen } = input
    const refused: {
      (step: Step): (name: BehindAnswer) => { readonly name: BehindAnswer; readonly step: O.Option<Step> }
      (name: BehindAnswer, step: Step): { readonly name: BehindAnswer; readonly step: O.Option<Step> }
    } = dual(2, (name: BehindAnswer, step: Step): { readonly name: BehindAnswer; readonly step: O.Option<Step> } => ({
      name,
      step: O.some(step)
    }))
    const noChangeHere = { name: "NoChange" as const, step: O.none() }
    if (seen.sawGroup !== lastGroup) return refused("GroupedSince", Story.rejected(GroupedSince.make({})))
    const onRow = O.match(top, {
      onNone: () =>
        seen.saw !== 0
          ? !covered && flags === NO_DECISION && lastGroup === 0
            ? O.some(noChangeHere)
            : O.some(refused("NoLongerThere", Story.rejected(NoLongerThere.make({}))))
          : covered
            ? input.asItReads
              ? O.some(noChangeHere)
              : O.none()
            : flags === NO_DECISION
              ? O.some(noChangeHere)
              : O.none(),
      onSome: ({ level }) =>
        seen.saw !== level.change
          ? !covered && flags === level.flags && level.change > lastGroup
            ? O.some(noChangeHere)
            : seen.saw > level.change
              ? O.some(
                  refused("PutBackSince", Story.rejected(PutBackSince.make({ by: level.by, change: level.change })))
                )
              : O.some(
                  refused("DecidedSince", Story.rejected(DecidedSince.make({ by: level.by, change: level.change })))
                )
          : (covered ? input.asItReads : flags === level.flags)
            ? O.some(noChangeHere)
            : O.none()
    })
    return O.match(onRow, {
      onSome: identity,
      onNone: () => {
        const undone = lastUndo(input.row)
        return seen.sawUndone !== undone.change
          ? refused("UndoneSince", Story.rejected(UndoneSince.make({ by: undone.by, change: undone.change })))
          : { name: "Taken" as const, step: O.none() }
      }
    })
  }

  interface RowActOptions {
    readonly actor: Actor
    readonly step: string
    readonly decision: ReviewDecision
    readonly screen: Screen
  }

  const decideRow: {
    (options: RowActOptions): (row: string) => Effect.Effect<Extract<Sent, { readonly _tag: "Nothing" | "RowAct" }>>
    (row: string, options: RowActOptions): Effect.Effect<Extract<Sent, { readonly _tag: "Nothing" | "RowAct" }>>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      row: string,
      { actor, step, decision, screen }: RowActOptions
    ): Effect.fn.Return<Extract<Sent, { readonly _tag: "Nothing" | "RowAct" }>, never> {
      as(actor)
      const texts = yield* regionTexts({ [row]: decision })
      const flags = texts[row]
      assertDefined(flags)
      const stack = stackOf(row)
      const top = A.last(stack)
      const saw = topOf(stack)
      const covered = coveredIn(known(), row)
      // On a covered row the screen says whether the press leaves it reading as it reads through its groups: then it is
      // no change, and recorded as nobody's (Benjamin, 2026-11-22: "No change, Ana's undo applies").
      const asItReads = covered && holdsAlready(foldRow(known(), row), decision)
      const sawUndone = undoneChange(row)
      const command = (seen: {
        readonly sawGroup: number
        readonly saw: number
        readonly sawUndone: number
        readonly covered: boolean
        readonly asItReads: boolean
      }) =>
        DecideRow.Command.make({
          importId,
          row: RowId.make(row),
          step,
          sawGroup: seen.sawGroup,
          covered: seen.covered,
          asItReads: seen.asItReads,
          opening: 0,
          saw: seen.saw,
          sawUndone: seen.sawUndone,
          flags,
          madeOn: 0,
          label: "act"
        })
      // From a screen that is behind, the same press says what that screen saw, and whether a group covers the row
      // and the press leaves it reading as it reads from what that screen holds, not from what is there now. The
      // model's checks, in its order: a group act it has not received; then on the row, a decision taken back (none
      // there, or an older one) or made since, with the exits for "no change" between; last, an undo on the row it
      // has not received.
      O.map(staleFor(actor, screen), (stale) => {
        const held = instancesOf(stale)
        const coveredThen = coveredIn(held, row)
        const staleTop = R.get(stale.tops, row)
        const staleUndo = R.get(stale.undone, row)
        assertTrue(O.isSome(staleTop), "every staged row starts with a top change of zero")
        assertTrue(O.isSome(staleUndo), "every staged row starts with an undo change of zero")
        const seen = {
          sawGroup: stale.lastGroup,
          saw: staleTop.value,
          sawUndone: staleUndo.value,
          covered: coveredThen,
          asItReads: coveredThen && holdsAlready(foldRow(held, row), decision)
        }
        if (seen.sawGroup === lastGroup && seen.saw === saw && seen.sawUndone === sawUndone) return
        if (seen.covered !== covered) behindCoveredOtherwise += 1
        const answer = behindRow({ top, covered: seen.covered, asItReads: seen.asItReads, flags, seen, row })
        if (answer.name === "Taken") {
          odd.push(`${step}: a press from a screen behind on ${row} would be taken`)
          return
        }
        steps.push(when(command(seen)), ...O.toArray(answer.step))
        // Refused or no change, nothing is recorded on the row or the import; the screen then catches up and sends it.
        steps.push(Story.then(Row.ref(`${importId}/${row}`)), Story.then(life))
        heldBack("DecideRow", answer.name)
      })
      steps.push(when(command({ sawGroup: lastGroup, saw, sawUndone, covered, asItReads })))
      touchedRows = A.append(touchedRows, row)
      // The row reads as this already, through its groups or by its own instance: the model records nothing.
      if (
        covered ? asItReads : flags === O.match(top, { onNone: () => NO_DECISION, onSome: (held) => held.level.flags })
      ) {
        noChange += 1
        if (covered) noChangeCovered += 1
        steps.push(Story.then(Row.ref(`${importId}/${row}`)), Story.then(life))
        return Sent.cases.Nothing.make({})
      }
      recording(actor)
      changes += 1
      const change = changes
      steps.push(
        Story.then(
          Row.ref(`${importId}/${row}`),
          RowDecided.Event.make({
            importId,
            organizationId: actor.organizationId,
            change,
            by: actor.memberId,
            step,
            flags,
            madeOn: 0,
            label: "act"
          })
        ),
        Story.then(
          life,
          ActCounted.Event.make({
            change,
            step,
            row: RowId.make(row),
            label: "act",
            holds: O.some(change),
            by: actor.memberId,
            actor: actor.memberId,
            actorName: O.some(actor.name),
            flags,
            madeOn: 0
          })
        )
      )
      own = R.set(own, row, A.append(stack, { level: levelOf({ change, by: actor.memberId, step, flags }), decision }))
      return Sent.cases.RowAct.make({ row, change })
    })
  )

  const undoRow: {
    (step: string, row: string, undo: number, screen: Screen): (actor: Actor) => Undid
    (actor: Actor, step: string, row: string, undo: number, screen: Screen): Undid
  } = dual(5, (actor: Actor, step: string, row: string, undo: number, screen: Screen): Undid => {
    as(actor)
    const stack = stackOf(row)
    const mine = O.exists(A.last(stack), (top) => top.level.change === undo && top.level.by === actor.memberId)
    const rest = A.dropRight(stack, 1)
    const under = A.last(rest)
    // The model takes the level brought to go under the decision put back only when it seals to what the row holds.
    const kept = stack.length >= 3
    const thirdLast = A.get(stack, stack.length - 3)
    const next = kept
      ? (() => {
          assertTrue(O.isSome(thirdLast), "the kept history has its third-last level")
          return thirdLast.value.level
        })()
      : noLevel
    const below = kept ? sealed(A.map(A.take(stack, stack.length - 3), (held) => held.level)) : ""
    // A group in force decided after the row's decision covers it: the screen says so, as it does for a row's act.
    const covered = coveredIn(known(), row)
    const commandSaw = (sawGroup: number) =>
      UndoRowStep.Command.make({
        importId,
        row: RowId.make(row),
        undo,
        step,
        sawGroup,
        covered,
        madeOn: 0,
        sawUndone: undoneChange(row),
        opening: 0,
        next,
        below
      })
    const command = commandSaw(lastGroup)
    const nothingNew = [Story.then(Row.ref(`${importId}/${row}`)), Story.then(life)]
    // From a screen that has not received the other person's last act on a group: refused before anything else.
    // From one that has every group act and not the other person's decision on this row, made over the sender's:
    // the undo is of a decision the row no longer holds on top, and says what that screen holds under it. Or, when
    // that person took their decision back too, of a decision the row holds on top again: refused for the undo.
    O.map(staleFor(actor, screen), (stale) => {
      if (stale.lastGroup !== lastGroup) {
        steps.push(when(commandSaw(stale.lastGroup)), Story.rejected(GroupedSince.make({})), ...nothingNew)
        heldBack("UndoRowStep", "GroupedSince")
        return
      }
      const then = O.match(R.get(stale.own, row), { onNone: A.empty, onSome: identity })
      const mineThen = O.exists(A.last(then), (top) => top.level.change === undo && top.level.by === actor.memberId)
      if (!mineThen) return
      const staleUndo = R.get(stale.undone, row)
      assertTrue(O.isSome(staleUndo), "every staged row has an undo comparison in the stale screen")
      const sawUndone = staleUndo.value
      // The row holds the sender's decision now as that screen shows it, with an undo on the row between that the
      // screen has not received (another person decided over it and took that back): held, with whose undo it was.
      const undone = lastUndo(row)
      if (mine && sawUndone === undone.change) return
      const keptThen = then.length >= 3
      const thirdLastThen = A.get(then, then.length - 3)
      const nextThen = keptThen
        ? (() => {
            assertTrue(O.isSome(thirdLastThen), "the stale kept history has its third-last level")
            return thirdLastThen.value.level
          })()
        : noLevel
      steps.push(
        when(
          UndoRowStep.Command.make({
            importId,
            row: RowId.make(row),
            undo,
            step,
            sawGroup: lastGroup,
            covered: coveredIn(instancesOf(stale), row),
            madeOn: 0,
            sawUndone,
            opening: 0,
            next: nextThen,
            below: keptThen ? sealed(A.map(A.take(then, then.length - 3), (held) => held.level)) : ""
          })
        ),
        mine
          ? Story.rejected(UndoneSince.make({ by: undone.by, change: undone.change }))
          : Story.rejected(NotYourStep.make({})),
        ...nothingNew
      )
      heldBack("UndoRowStep", mine ? "UndoneSince" : "NotYourStep")
    })
    // Someone else decided the row since: it holds no decision of the sender's to take back.
    if (!mine) {
      steps.push(when(command), Story.rejected(NotYourStep.make({})), ...nothingNew)
      return "NotYourStep"
    }
    // The decision lies under a later group in force: it is not taken back from under it.
    if (covered) {
      rowGroupedAfter += 1
      steps.push(when(command), Story.rejected(GroupedAfter.make({ last: topGroup })), ...nothingNew)
      return "GroupedAfter"
    }
    recording(actor)
    changes += 1
    if (kept) sealedUndos += 1
    const level = O.match(under, { onNone: () => noLevel, onSome: (held) => held.level })
    steps.push(
      when(command),
      Story.then(Row.ref(`${importId}/${row}`), StepUndone.Event.make({ next, below, undo, step, by: actor.memberId })),
      Story.then(
        life,
        ActCounted.Event.make({
          change: changes,
          step,
          row: RowId.make(row),
          label: "undo",
          holds: level.change === 0 ? O.none() : O.some(level.change),
          by: level.by,
          actor: actor.memberId,
          actorName: O.some(actor.name),
          flags: level.flags,
          madeOn: level.madeOn
        })
      )
    )
    touchedRows = A.append(touchedRows, row)
    own = R.set(own, row, rest)
    undoneOf = R.set(undoneOf, row, LastUndo.make({ change: undo, by: actor.memberId }))
    return "taken"
  })

  interface GroupActOptions {
    readonly actor: Actor
    readonly step: string
    readonly screen: Screen
  }

  const decideGroup: {
    (
      options: GroupActOptions
    ): (parts: ReadonlyArray<Part>) => Effect.Effect<Extract<Sent, { readonly _tag: "GroupAct" }>>
    (parts: ReadonlyArray<Part>, options: GroupActOptions): Effect.Effect<Extract<Sent, { readonly _tag: "GroupAct" }>>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      parts: ReadonlyArray<Part>,
      { actor, step, screen }: GroupActOptions
    ): Effect.fn.Return<Extract<Sent, { readonly _tag: "GroupAct" }>, S.SchemaError> {
      as(actor)
      const patch = yield* S.encodeEffect(GroupPatches)(A.map(parts, (part) => part.patch))
      const rows = yield* S.encodeEffect(GroupRows)(A.map(parts, (part) => part.rows))
      const count = A.reduce(parts, 0, (n, part) => n + part.rows.length)
      const command = (seen: number) =>
        DecideGroup.Command.make({ importId, step, opening: 0, seen, madeOn: 0, patch, rows, count, label: "group" })
      // From a screen that has not received the other person's last act: the review moved on, nothing is recorded.
      O.map(staleFor(actor, screen), (stale) => {
        if (stale.changes === changes) return
        steps.push(
          when(command(stale.changes)),
          Story.rejected(ReviewMovedOn.make({ last: changes })),
          Story.then(Group.ref(`${importId}/${step}`)),
          Story.then(life)
        )
        heldBack("DecideGroup", "ReviewMovedOn")
      })
      steps.push(when(command(changes)))
      recording(actor)
      changes += 1
      const change = changes
      steps.push(
        Story.then(
          Group.ref(`${importId}/${step}`),
          GroupDecided.Event.make({
            importId,
            organizationId: actor.organizationId,
            change,
            by: actor.memberId,
            byName: O.some(actor.name),
            step,
            patch,
            rows,
            count,
            madeOn: 0,
            label: "group",
            under: topGroup
          })
        ),
        Story.then(
          life,
          GroupCounted.Event.make({ change, step, rows: count, label: "group", by: actor.memberId, top: change })
        )
      )
      groups = A.append(groups, {
        ...GroupUnit.make({ change, undoneAt: 0, parts }),
        step,
        by: actor.memberId,
        under: topGroup,
        count
      })
      topGroup = change
      lastGroup = change
      touchedGroups = A.append(touchedGroups, step)
      return Sent.cases.GroupAct.make({ step, change })
    }, Effect.orDie)
  )

  const undoGroup: {
    (step: string, screen: Screen): (actor: Actor) => Undid
    (actor: Actor, step: string, screen: Screen): Undid
  } = dual(3, (actor: Actor, step: string, screen: Screen): Undid =>
    O.match(
      A.findFirst(groups, (group) => group.step === step),
      {
        onNone: (): Undid => "NotYourStep",
        onSome: (group): Undid => {
          as(actor)
          const commandSaw = (seen: number) =>
            UndoGroup.Command.make({ importId, step, undo: group.change, opening: 0, seen })
          const command = commandSaw(changes)
          const nothingNew = [Story.then(Group.ref(`${importId}/${step}`)), Story.then(life)]
          if (group.undoneAt !== 0 || group.by !== actor.memberId) {
            steps.push(when(command), Story.rejected(NotYourStep.make({})), ...nothingNew)
            return "NotYourStep"
          }
          // A later group is in force over it: only the last in force is taken back.
          if (group.change !== topGroup) {
            steps.push(when(command), Story.rejected(GroupedAfter.make({ last: topGroup })), ...nothingNew)
            return "GroupedAfter"
          }
          // From a screen that has not received the other person's last act: the review moved on, nothing is
          // recorded, and the same undo is taken once the screen has every change.
          O.map(staleFor(actor, screen), (stale) => {
            if (stale.changes === changes) return
            steps.push(
              when(commandSaw(stale.changes)),
              Story.rejected(ReviewMovedOn.make({ last: changes })),
              ...nothingNew
            )
            behindGroupUndos += 1
            heldBack("UndoGroup", "ReviewMovedOn")
          })
          const named = A.flatMap(group.parts, (part) => part.rows)
          if (A.some(named, (row) => O.exists(A.last(stackOf(row)), (top) => top.level.change > group.change))) {
            behindRowActs += 1
          }
          recording(actor)
          changes += 1
          const change = changes
          steps.push(
            when(command),
            Story.then(Group.ref(`${importId}/${step}`), GroupUndone.Event.make({ change })),
            Story.then(
              life,
              GroupCounted.Event.make({
                change,
                step,
                rows: group.count,
                label: "undo",
                by: actor.memberId,
                top: group.under
              })
            )
          )
          groups = A.map(groups, (g) => (g.step === step ? { ...g, undoneAt: change } : g))
          topGroup = group.under
          lastGroup = change
          touchedGroups = A.append(touchedGroups, step)
          return "taken"
        }
      }
    )
  )
  return {
    steps,
    readings,
    pressed,
    odd,
    known,
    decideRow,
    decideGroup,
    /** Takes back what a press sent: a row's act by UndoRowStep.Command, a group act by UndoGroup.Command. */
    undo: dual<
      (step: string, sent: Sent, screen: Screen) => (actor: Actor) => Undid,
      (actor: Actor, step: string, sent: Sent, screen: Screen) => Undid
    >(4, (actor: Actor, step: string, sent: Sent, screen: Screen): Undid =>
      Sent.match(sent, {
        Nothing: (): Undid => "taken",
        RowAct: ({ row, change }) => undoRow(actor, step, row, change, screen),
        GroupAct: (group) => undoGroup(actor, group.step, screen)
      })
    ),
    /** Reads back every instance the last press touched, then keeps all of them as they stand. */
    mark: (): void => {
      for (const row of A.dedupe(touchedRows)) {
        steps.push(
          Story.state(Row.ref(`${importId}/${row}`), (state) => {
            readRows = R.set(readRows, row, state)
          })
        )
      }
      for (const step of A.dedupe(touchedGroups)) {
        steps.push(
          Story.state(Group.ref(`${importId}/${step}`), (state) => {
            readGroups = R.set(readGroups, step, state)
          })
        )
      }
      const change = changes
      steps.push(
        Story.state(life, () => {
          readings.push({ change, rows: readRows, groups: readGroups })
        })
      )
      pressed.push(pressing)
      pressing = []
      touchedRows = []
      touchedGroups = []
    },
    /**
     * How many groups are in force now, how deep the deepest row's own history is, and the rows two or more groups in
     * force name.
     */
    depth: () => {
      const inForce = A.filter(groups, (group) => group.undoneAt === 0)
      const named = A.flatMap(inForce, (group) => A.dedupe(A.flatMap(group.parts, (part) => part.rows)))
      return {
        inForce: inForce.length,
        deepest: A.reduce(R.values(own), 0, (most, stack) => Math.max(most, stack.length)),
        stacked:
          inForce.length < 2
            ? []
            : R.keys(
                R.filter(
                  A.groupBy(named, (row) => row),
                  (rows) => rows.length >= 2
                )
              )
      }
    },
    /** How many parts the group act a step sent has: more than one when its rows got different patches. */
    partsIn: (step: string): number =>
      O.match(
        A.findFirst(groups, (group) => group.step === step),
        { onNone: () => 0, onSome: (group) => group.parts.length }
      ),
    /**
     * The group undos taken behind a later row act on their rows, the row undos that brought a sealed level, the row
     * undos refused under a later group, the no-change row acts, and what each press from a screen behind came to.
     */
    reached: () => {
      const answered = (key: string): number => {
        const count = R.get(behindAnswers, key)
        assertTrue(O.isSome(count), `the reported answer category is initialized: ${key}`)
        return count.value
      }
      return {
        behindRowActs,
        sealedUndos,
        rowGroupedAfter,
        noChange,
        noChangeCovered,
        behindGroupedSince: answered("DecideRow GroupedSince"),
        behindDecidedSince: answered("DecideRow DecidedSince"),
        behindPutBackSince: answered("DecideRow PutBackSince"),
        behindNoLongerThere: answered("DecideRow NoLongerThere"),
        behindNoChange: answered("DecideRow NoChange"),
        behindUndoGroupedSince: answered("UndoRowStep GroupedSince"),
        behindUndoNotYourStep: answered("UndoRowStep NotYourStep"),
        behindUndoUndoneSince: answered("UndoRowStep UndoneSince"),
        behindCoveredOtherwise,
        behindReviewMovedOn: answered("DecideGroup ReviewMovedOn"),
        behindUndoneSince: answered("DecideRow UndoneSince"),
        behindGroupUndos
      }
    }
  }
}
type ModelSide = ReturnType<typeof modelSide>

/** The instances of one reading, decoded: a row's flags as the region's decision, a group's texts as its parts. */
const decoded = Effect.fnUntraced(function* (reading: Reading): Effect.fn.Return<Instances, never> {
  const own = yield* Effect.forEach(
    R.toEntries(reading.rows),
    Effect.fnUntraced(function* ([row, state]): Effect.fn.Return<O.Option<readonly [string, Own]>, never> {
      if (!RowState.guards.Decided(state)) return O.none<readonly [string, Own]>()
      const decision = yield* Effect.orDie(S.decodeEffect(Flags)(state.flags))
      return O.map(
        R.get(toRegionDecisions({ [row]: decision }), row),
        (region) => [row, { change: state.change, decision: region }] as const
      )
    }),
    { concurrency: 1 }
  )
  const groups = yield* Effect.forEach(
    R.values(reading.groups),
    Effect.fnUntraced(function* (state): Effect.fn.Return<O.Option<GroupUnit>, S.SchemaError> {
      if (!GroupState.guards.Decided(state)) return O.none<GroupUnit>()
      const patches = yield* S.decodeEffect(GroupPatches)(state.patch)
      const rows = yield* S.decodeEffect(GroupRows)(state.rows)
      const parts = A.zipWith(patches, rows, (patch, named): Part => Part.make({ patch, rows: named }))
      // The group's standing as the fold's unit says it: 0 in force, else the change that undid it.
      const undoneAt = yield* S.encodeEffect(ActStandingFromUndoneAt)(state.standing)
      return O.some<GroupUnit>(GroupUnit.make({ change: state.change, undoneAt, parts }))
    }, Effect.orDie),
    { concurrency: 1 }
  )
  const instances: Instances = { own: R.fromEntries(A.getSomes(own)), groups: A.getSomes(groups) }
  return instances
})

/** The rows where the fold of the model's instances and the decisions `act` holds say different things. */
const apartFrom: {
  (expected: Readonly<Record<string, string>>): (reading: Reading) => Effect.Effect<ReadonlyArray<string>>
  (reading: Reading, expected: Readonly<Record<string, string>>): Effect.Effect<ReadonlyArray<string>>
} = dual(
  2,
  Effect.fnUntraced(function* (
    reading: Reading,
    expected: Readonly<Record<string, string>>
  ): Effect.fn.Return<ReadonlyArray<string>, never> {
    const instances = yield* decoded(reading)
    const folded = yield* regionTexts(fold(instances))
    const comparisons = A.map(A.dedupe([...R.keys(folded), ...R.keys(expected)]), (row) =>
      ComparedRow.make({ row, ...R.getSomes({ folded: R.get(folded, row), expected: R.get(expected, row) }) })
    )
    return A.map(
      A.filter(comparisons, (comparison) => comparison.folded !== comparison.expected),
      ({ row, folded, expected }) => `${row}: the fold ${folded}, act ${expected}`
    )
  })
)

// ---------------------------------------------------------------------------------------------------------------
// People on live screens, `act` as the reference
// ---------------------------------------------------------------------------------------------------------------

/** Which step last named each row: an undo or a redo has an answer only while its rows still carry the touch it left. */
type Touches = Readonly<Record<string, number>>

/** A press as it was translated and sent, kept for its undo, with the touches it found on its rows and left there. */
interface Done {
  readonly action: Action
  readonly unit: Unit
  readonly sent: Sent
  readonly prior: Touches
  readonly after: Touches
}
/** A press taken back, kept for its redo: the touches its undo left (none when it had no answer) and its own. */
interface Undone {
  readonly action: Action
  readonly unit: Unit
  readonly expect: O.Option<Touches>
  readonly after: Touches
}
/** One person's histories: the units they sent, and `act`'s own steps beside them. */
interface Person {
  readonly undo: ReadonlyArray<Done>
  readonly redo: ReadonlyArray<Undone>
  readonly steps: { readonly undo: ReadonlyArray<UndoStep>; readonly redo: ReadonlyArray<UndoStep> }
}
const nobody: Person = { undo: [], redo: [], steps: { undo: [], redo: [] } }

/**
 * How a press is translated and sent. `redo`: "same" sends the undone unit's own rows and patches again; "again"
 * presses the action again on the screen (counterexample C1). `rows`: "changed" sends only the rows whose decision the
 * press changed; "written" every row `act` wrote, a covered row's no-change press included (counterexample C2, which
 * the model now answers "no change", so both agree; the properties send "written" for three presses in ten).
 * `screen`: "behindOne" and "behindAll" send the press first as a screen would that has not received the other
 * person's last act, or any of their acts since the presser's own last change.
 */
interface How {
  readonly redo: "same" | "again"
  readonly rows: "changed" | "written"
  readonly screen: Screen
}
const right: How = { redo: "same", rows: "changed", screen: "live" }

type Recheck = Parameters<typeof act>[0]["recheck"]

/** What one press came to: what kind of press, what it sent, whether the reference had an answer, any refusal. */
interface Pressed {
  readonly kind: "new" | "undo" | "redo"
  readonly sent: Sent
  readonly answer: boolean
  readonly undid: Undid
  /** The rows the press wrote, or the undo took back. */
  readonly rows: ReadonlyArray<string>
}

/**
 * A review on live screens, judged by one reference: one shared map of decisions, which `act` changes press by press,
 * each person's history kept apart (an undo is `act`'s undo of the presser's own last step over the map as it is).
 * An undo or a redo has an answer only while nobody, the presser included, named its rows since; where it has none,
 * `act` would overwrite somebody's later decision, so the reference takes the model's fold as the map and judges later
 * presses from there. A refused undo leaves the map as it is: one refused because a later group is in force stays on
 * the person's history, one refused as not theirs is dropped. Every press is also translated and sent to the model,
 * and after it the texts `act` holds are kept where there is an answer, to compare with the fold of what the model
 * holds. Both screens are live: each holds every change, so each draws the shared map.
 */
const liveReview = (input: {
  readonly side: ModelSide
  readonly rows: (decisions: Readonly<Record<string, ReviewDecision>>) => ReadonlyArray<ReviewRow>
  readonly recheck: Recheck
  /** Which steps count as naming a row: any whose rows hold it (the default), or only one that changed it. */
  readonly touching: "named" | "changed"
}) => {
  let decisions = HashMap.empty<string, ReviewDecision>()
  let people: Readonly<Record<string, Person>> = { [dana.memberId]: nobody, [ana.memberId]: nobody }
  let touch: Touches = R.fromEntries(A.map(input.rows({}), (row) => [row.id, 0]))
  let tick = 0
  let presses = 0
  const expected: Array<O.Option<Readonly<Record<string, string>>>> = []
  const apart: Array<string> = []
  const checking = { recheck: input.recheck }
  const stateOf = (steps: Person["steps"]): ReviewState => ({ decisions, undo: steps.undo, redo: steps.redo })
  const personOf = (actor: Actor): Person => {
    const person = R.get(people, actor.memberId)
    assertTrue(O.isSome(person), "both actors begin with their own empty history")
    return person.value
  }
  const touchOf = (row: string): number => {
    const touched = R.get(touch, row)
    assertTrue(O.isSome(touched), "every review row starts with touch zero")
    return touched.value
  }
  const rowsOf = (step: UndoStep): ReadonlyArray<string> => step.before.pipe(HashMap.keys, A.fromIterable)
  const look = () => {
    const rows = input.rows(saved(stateOf(nobody.steps)))
    return {
      rows,
      views: viewRows({
        columns: reviewColumns,
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state: stateOf(nobody.steps),
        ...checking
      })
    }
  }
  /**
   * Each row of a step gets a new touch (with `touching: "changed"`, only a row whose decision it changed from
   * `before`): what it carried before, and what it carries now.
   */
  const touchStep: {
    (
      before: HashMap.HashMap<string, ReviewDecision>
    ): (step: UndoStep) => { readonly prior: Touches; readonly after: Touches }
    (
      step: UndoStep,
      before: HashMap.HashMap<string, ReviewDecision>
    ): { readonly prior: Touches; readonly after: Touches }
  } = dual(
    2,
    (
      step: UndoStep,
      before: HashMap.HashMap<string, ReviewDecision>
    ): { readonly prior: Touches; readonly after: Touches } => {
      const rows = rowsOf(step)
      const prior: Touches = R.fromEntries(A.map(rows, (row) => [row, touchOf(row)] as const))
      for (const row of rows) {
        const unchanged = O.match(HashMap.get(decisions, row), {
          onNone: () => !O.exists(HashMap.get(before, row), (decision) => !ReviewDecision.isEmpty(decision)),
          onSome: (now) => holdsAlready(HashMap.get(before, row), now)
        })
        if (input.touching === "changed" && unchanged) continue
        tick += 1
        touch = R.set(touch, row, tick)
      }
      const after: Touches = R.fromEntries(A.map(rows, (row) => [row, touchOf(row)] as const))
      return { prior, after }
    }
  )
  /** Every step's rows still carry the touches it expects. */
  const stands: {
    (touches: O.Option<Touches>): (rows: ReadonlyArray<string>) => boolean
    (rows: ReadonlyArray<string>, touches: O.Option<Touches>): boolean
  } = dual(2, (rows: ReadonlyArray<string>, touches: O.Option<Touches>): boolean =>
    O.exists(touches, (t) => A.every(rows, (row) => O.exists(R.get(t, row), (n) => n === touchOf(row))))
  )
  /** Where there is no answer: the map becomes the model's fold, and every row it moved, or `also` names, is touched. */
  const follow = (also: ReadonlyArray<string>): HashMap.HashMap<string, ReviewDecision> => {
    const before = decisions
    decisions = HashMap.fromIterable(R.toEntries(fold(input.side.known())))
    const rows = A.dedupe([...HashMap.keys(before), ...HashMap.keys(decisions), ...also])
    for (const row of rows) {
      const moved = O.match(HashMap.get(decisions, row), {
        onNone: () => !holdsAlready(HashMap.get(before, row), undecided),
        onSome: (now) => !holdsAlready(HashMap.get(before, row), now)
      })
      if (moved || A.contains(also, row)) {
        tick += 1
        touch = R.set(touch, row, tick)
      }
    }
    return before
  }
  /** `act`'s step for what the model did, on every row that moved and on `also`. */
  const stepFrom: {
    (also: ReadonlyArray<string>): (before: HashMap.HashMap<string, ReviewDecision>) => UndoStep
    (before: HashMap.HashMap<string, ReviewDecision>, also: ReadonlyArray<string>): UndoStep
  } = dual(2, (before: HashMap.HashMap<string, ReviewDecision>, also: ReadonlyArray<string>): UndoStep => {
    const rows = A.filter(A.dedupe([...HashMap.keys(before), ...HashMap.keys(decisions), ...also]), (row) => {
      const now = HashMap.get(decisions, row)
      return A.contains(also, row) || O.isNone(now) || !holdsAlready(HashMap.get(before, row), now.value)
    })
    return {
      label: "as the model has it",
      before: HashMap.fromIterable(A.map(rows, (row) => [row, HashMap.get(before, row)] as const)),
      focus: O.none()
    }
  })

  interface SendOptions {
    readonly actor: Actor
    readonly step: string
    readonly action: Action
    readonly how: How
  }

  /** Sends one unit as the model's commands: nothing, one row's act or one group act. */
  const send: {
    (options: SendOptions): (unit: Unit) => Effect.Effect<Sent>
    (unit: Unit, options: SendOptions): Effect.Effect<Sent>
  } = dual(
    2,
    Effect.fnUntraced(function* (unit: Unit, { actor, step, action, how }: SendOptions): Effect.fn.Return<Sent, never> {
      const after = (written: Written) => applyPatch(HashMap.get(decisions, written.row), written.patch)
      const sending =
        how.rows === "written"
          ? unit
          : A.filter(unit, (written) => !holdsAlready(HashMap.get(decisions, written.row), after(written)))
      if (!A.isReadonlyArrayNonEmpty(sending)) return Sent.cases.Nothing.make({})
      if (isGroupAct(action, sending.length)) {
        return yield* input.side.decideGroup(partsOf(sending), { actor, step, screen: how.screen })
      }
      if (sending.length > 1) apart.push(`${step}: ${action.type} changed ${sending.length} rows and is no group act`)
      const one = A.headNonEmpty(sending)
      return yield* input.side.decideRow(one.row, { actor, step, decision: after(one), screen: how.screen })
    })
  )

  /** The translation says of every row what `act` wrote. */
  const agrees: {
    (unit: Unit, written: ReadonlyArray<string>, next: ReviewState): (step: string) => void
    (step: string, unit: Unit, written: ReadonlyArray<string>, next: ReviewState): void
  } = dual(4, (step: string, unit: Unit, written: ReadonlyArray<string>, next: ReviewState): void => {
    const rows = A.map(unit, (w) => w.row)
    if (rows.length !== written.length || !A.every(written, (row) => A.contains(rows, row))) {
      apart.push(`${step}: the translation wrote ${A.join(rows, ",")}, act ${A.join(written, ",")}`)
    }
    for (const w of unit) {
      const ours = applyPatch(HashMap.get(decisions, w.row), w.patch)
      O.match(HashMap.get(next.decisions, w.row), {
        onNone: () => apart.push(`${step} ${w.row}: the patch is not act's`),
        onSome: (acts) => {
          if (!sameDecision(ours, acts)) apart.push(`${step} ${w.row}: the patch is not act's`)
        }
      })
    }
  })

  interface PressOptions {
    readonly action: Action
    readonly how: How
  }

  const press: {
    (options: PressOptions): (actor: Actor) => Effect.Effect<Pressed>
    (actor: Actor, options: PressOptions): Effect.Effect<Pressed>
  } = dual(
    2,
    Effect.fnUntraced(function* (actor: Actor, { action, how }: PressOptions): Effect.fn.Return<Pressed, never> {
      const shown = look()
      const person = personOf(actor)
      const step = `press-${presses}`
      presses += 1
      const actOn: {
        (pressed: Action): (steps: Person["steps"]) => ReturnType<typeof act>
        (steps: Person["steps"], pressed: Action): ReturnType<typeof act>
      } = dual(2, (steps: Person["steps"], pressed: Action): ReturnType<typeof act> =>
        act({
          columns: reviewColumns,
          fixable: fixableBy([]),
          rejects: false,
          rows: shown.rows,
          state: stateOf(steps),
          action: pressed,
          ...checking
        })
      )
      let pressed: Pressed = { kind: "new", sent: Sent.cases.Nothing.make({}), answer: true, undid: "taken", rows: [] }
      if (action.type === "undo") {
        O.map(O.all([A.last(person.undo), A.last(person.steps.undo)]), ([done, taken]) => {
          const answer = stands(rowsOf(taken), O.some(done.after))
          const undid = input.side.undo(actor, step, done.sent, how.screen)
          pressed = { kind: "undo", sent: done.sent, answer, undid, rows: A.map(done.unit, (w) => w.row) }
          if (Undid.is.NotYourStep(undid)) {
            people = R.set(people, actor.memberId, {
              ...person,
              undo: A.dropRight(person.undo, 1),
              steps: { ...person.steps, undo: A.dropRight(person.steps.undo, 1) }
            })
          }
          if (Undid.is.taken(undid)) {
            const out = actOn({ undo: [taken], redo: [] }, action)
            if (answer) {
              decisions = out.state.decisions
              touch = { ...touch, ...done.prior }
            } else {
              follow([...R.keys(done.after), ...A.map(done.unit, (w) => w.row)])
            }
            people = R.set(people, actor.memberId, {
              undo: A.dropRight(person.undo, 1),
              redo: A.append(person.redo, {
                action: done.action,
                unit: done.unit,
                expect: answer ? O.some(done.prior) : O.none(),
                after: done.after
              }),
              steps: { undo: A.dropRight(person.steps.undo, 1), redo: [...person.steps.redo, ...out.state.redo] }
            })
          }
        })
      } else if (action.type === "redo") {
        yield* O.match(O.all([A.last(person.redo), A.last(person.steps.redo)]), {
          onNone: () => Effect.void,
          onSome: Effect.fnUntraced(function* ([back, mirror]): Effect.fn.Return<void, never> {
            const answer = stands(rowsOf(mirror), back.expect)
            const out = actOn({ undo: [], redo: [mirror] }, action)
            // A redo is a new act. "same": the undone unit's own rows and patches, on the decisions as they are now.
            const unit =
              how.redo === "same" ? back.unit : patchesFor({ views: shown.views, decisions, action: back.action })
            const sent = yield* send(unit, { actor, step, action: back.action, how })
            pressed = { kind: "redo", sent, answer, undid: "taken", rows: A.map(unit, (w) => w.row) }
            let done: Done
            let taken: UndoStep
            if (answer) {
              const expectedTouches = back.expect
              assertTrue(O.isSome(expectedTouches), "a redo with an answer has expected touches")
              decisions = out.state.decisions
              touch = { ...touch, ...back.after }
              // Redo receives exactly one source step above; travel always moves its mirror onto undo.
              const redone = out.state.undo[0]
              assertDefined(redone)
              taken = redone
              done = {
                action: back.action,
                unit,
                sent,
                prior: expectedTouches.value,
                after: back.after
              }
            } else {
              const before = follow([])
              taken = stepFrom(
                before,
                A.map(unit, (w) => w.row)
              )
              const touched = touchStep(taken, before)
              done = { action: back.action, unit, sent, ...touched }
            }
            people = R.set(people, actor.memberId, {
              undo: A.append(person.undo, done),
              redo: A.dropRight(person.redo, 1),
              steps: { undo: A.append(person.steps.undo, taken), redo: A.dropRight(person.steps.redo, 1) }
            })
          })
        })
      } else {
        const unit = patchesFor({ views: shown.views, decisions, action })
        const out = actOn(nobody.steps, action)
        agrees(step, unit, changedOf(out), out.state)
        const sent = yield* send(unit, { actor, step, action, how })
        pressed = { kind: "new", sent, answer: true, undid: "taken", rows: A.map(unit, (w) => w.row) }
        const before = decisions
        decisions = out.state.decisions
        // `act` takes a step only when it wrote a row, and only then starts a new future.
        O.map(A.head(out.state.undo), (taken) => {
          const touched = touchStep(taken, before)
          people = R.set(people, actor.memberId, {
            undo: A.append(person.undo, { action, unit, sent, ...touched }),
            redo: [],
            steps: { undo: A.append(person.steps.undo, taken), redo: [] }
          })
        })
      }
      input.side.mark()
      const held = yield* textsOf(toServerDecisions(saved(stateOf(nobody.steps))))
      expected.push(pressed.answer && pressed.undid === "taken" ? O.some(held) : O.none())
      return pressed
    })
  )

  return {
    look,
    press,
    expected,
    apart,
    /** `act`'s own history for one person: what an undo or a redo would take. */
    history: (actor: Actor): Person["steps"] => personOf(actor).steps
  }
}

/**
 * Runs the story the presses wrote, then folds every reading where the reference had an answer and holds it beside
 * what `act` held after that press.
 */
const verdict: {
  (
    expected: ReadonlyArray<O.Option<Readonly<Record<string, string>>>>
  ): (side: ModelSide) => Effect.Effect<ReadonlyArray<string>, StoryFailure>
  (
    side: ModelSide,
    expected: ReadonlyArray<O.Option<Readonly<Record<string, string>>>>
  ): Effect.Effect<ReadonlyArray<string>, StoryFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (
    side: ModelSide,
    expected: ReadonlyArray<O.Option<Readonly<Record<string, string>>>>
  ): Effect.fn.Return<ReadonlyArray<string>, StoryFailure> {
    yield* story(...side.steps)
    expect(side.readings.length).toBe(expected.length)
    const apart = yield* Effect.forEach(
      A.zip(side.readings, expected),
      ([reading, held]) =>
        O.match(held, {
          onNone: () => Effect.succeed(A.empty<string>()),
          onSome: (texts) => apartFrom(reading, texts)
        }),
      { concurrency: 1 }
    )
    return A.flatMap(apart, (rows, index) => A.map(rows, (row) => `press ${index}, ${row}`))
  })
)

type MemberClient = Effect.Success<ReturnType<Effect.Success<ReturnType<typeof modelWorld>>["memberAs"]>>
type ReviewSnapshot = Effect.Success<ReturnType<MemberClient["ImportReview"]>>
type StreamEntries = Effect.Success<ReturnType<MemberClient["ImportActs"]["list"]>>["entries"]

const memberFrom = (actor: Actor) =>
  Member.make({
    id: MemberId.make(actor.memberId),
    name: actor.memberId,
    role: actor.role,
    organizationId: OrganizationId.make(actor.organizationId),
    organizationName: actor.organizationId
  })

/** Replay the same presses through the member Api and resume a screen from a generated checkpoint. */
const screenReads = Effect.fnUntraced(function* (input: {
  readonly side: ModelSide
  readonly table: StagedTable
  readonly pick: number
}): Effect.fn.Return<ReadonlyArray<string>, never, Scope.Scope> {
  const owner = memberFrom(dana)
  const other = memberFrom(ana)
  const world = yield* modelWorld({ importId, table: input.table, owner, members: [owner, other] })
  const screen = yield* world.memberAs(owner)
  const colleague = yield* world.memberAs(other)
  const { pressed, readings } = input.side
  const checkpoint = input.pick % (pressed.length + 1)
  const apart: Array<string> = []
  const entriesAfter = Effect.fnUntraced(function* (after: number): Effect.fn.Return<StreamEntries> {
    const page = yield* screen.ImportActs.list(importId, { after, take: 10_000 }).pipe(Effect.orDie)
    expect(page.cursor).toBeNull()
    return page.entries
  })
  const read = Effect.fnUntraced(function* (press: ReadonlyArray<Sending>): Effect.fn.Return<ReviewSnapshot> {
    const commits = yield* Effect.forEach(
      press,
      ({ command, actor }) => {
        const client = actor.memberId === owner.id ? screen : colleague
        return Match.value(command).pipe(
          Match.tagsExhaustive({
            DecideRow: (command) => client.DecideRow(command),
            UndoRowStep: (command) => client.UndoRowStep(command),
            DecideGroup: (command) => client.DecideGroup(command),
            UndoGroup: (command) => client.UndoGroup(command)
          }),
          Effect.match({ onFailure: () => [], onSuccess: (receipt) => receipt.commits })
        )
      },
      { concurrency: 1 }
    )
    yield* world.drain
    return yield* screen.ImportReview({ importId }, { atLeast: A.flatten(commits) }).pipe(Effect.orDie)
  })
  let snapshot = yield* read([])
  let cursor = 0
  for (const [index, press] of A.zip(A.range(0, pressed.length), pressed)) {
    const current = yield* read(press)
    const expected = readings[index]
    assertDefined(expected)
    expect(current.place.change).toBe(expected.change)
    const texts = yield* textsOf(R.fromEntries(A.map(current.decisions, (row) => [row.row, row.decision] as const)))
    const differs = yield* apartFrom(expected, texts)
    apart.push(...A.map(differs, (row) => `press ${index}, ImportReview at change ${current.place.change}: ${row}`))
    if (index + 1 === checkpoint) {
      snapshot = current
      const before = yield* entriesAfter(0)
      cursor = O.match(A.last(before), { onNone: () => 0, onSome: ({ envelope }) => envelope.seq })
    }
  }

  const tail = yield* entriesAfter(cursor)
  const all = yield* entriesAfter(0)
  expect(A.map(tail, ({ envelope }) => envelope.seq)).toEqual(
    A.map(
      A.filter(all, ({ envelope }) => envelope.seq > cursor),
      ({ envelope }) => envelope.seq
    )
  )
  if (!A.isReadonlyArrayNonEmpty(readings)) return apart
  const last = A.lastNonEmpty(readings)
  const initial = {
    own: R.map(snapshot.own, ({ change, decision }) => ReviewFold.Own.make({ change, decision })),
    groups: R.fromEntries(
      A.map(
        snapshot.groups,
        ({ step, change, parts }) => [step, GroupUnit.make({ change, parts, undoneAt: 0 })] as const
      )
    )
  }
  const resumed = yield* Effect.reduce(
    tail,
    () => initial,
    (held, { event }) =>
      Match.value(event).pipe(
        Match.tags({
          ActCounted: Effect.fnUntraced(function* ({
            holds,
            row,
            flags
          }): Effect.fn.Return<typeof initial, S.SchemaError> {
            // A row that holds no decision after the act has nothing of its own, and no flags to read.
            return yield* O.match(holds, {
              onNone: () => Effect.succeed({ ...held, own: R.remove(held.own, row) }),
              onSome: (change) =>
                Effect.map(S.decodeEffect(FlagsText)(flags), (decision) => ({
                  ...held,
                  own: R.set(held.own, row, ReviewFold.Own.make({ change, decision }))
                }))
            })
          }, Effect.orDie),
          GroupDecided: Effect.fnUntraced(function* ({
            step,
            change,
            patch,
            rows
          }): Effect.fn.Return<typeof initial, S.SchemaError> {
            const patches = yield* S.decodeEffect(GroupPatches)(patch)
            const named = yield* S.decodeEffect(GroupRows)(rows)
            const parts = A.zipWith(patches, named, (patch, rows) => Part.make({ patch, rows }))
            return { ...held, groups: R.set(held.groups, step, GroupUnit.make({ change, parts, undoneAt: 0 })) }
          }, Effect.orDie),
          GroupCounted: ({ step, change, top }) =>
            Effect.succeed(top === change ? held : { ...held, groups: R.remove(held.groups, step) })
        }),
        Match.orElse(() => Effect.succeed(held))
      )
  )
  const folded = ReviewFold.fold(ReviewFold.Instances.make({ own: resumed.own, groups: R.values(resumed.groups) }))
  const texts = yield* textsOf(folded)
  const varies = yield* apartFrom(last, texts)
  return [
    ...apart,
    ...A.map(varies, (row) => `replayed after cursor ${cursor} at change ${snapshot.place.change}: ${row}`)
  ]
})

/** The decisions as plain flags, to compare by value. */
const flagsOf = (decisions: Readonly<Record<string, ReviewDecision>>) => R.map(decisions, (d) => toFlags(d))

// ---------------------------------------------------------------------------------------------------------------
// 1. The fold, one example per rule
// ---------------------------------------------------------------------------------------------------------------

const typedSku = ReviewDecision.make({ edits: { sku: "HB-8" } })
const typeUom = (value: string) => Patch.cases.edit.make({ kind: "edit", column: "uom", value })
const acceptUom = Patch.cases.accept.make({ kind: "accept", column: "uom", lift: false })
const groupOf: {
  (parts: ReadonlyArray<Part>, undoneAt: number): (change: number) => GroupUnit
  (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit
} = dual(3, (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit =>
  GroupUnit.make({ change, undoneAt, parts })
)

it("the fold: a row's own decision is what it reads as when no group is over it", () => {
  const instances: Instances = { own: { "row-1": { change: 3, decision: typedSku } }, groups: [] }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { sku: "HB-8" } } })
})

it("the fold: a group in force over a row applies its patch, to a row with no decision of its own too", () => {
  const instances: Instances = {
    own: { "row-1": { change: 3, decision: typedSku } },
    groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 0)]
  }
  expect(flagsOf(fold(instances))).toEqual({
    "row-1": { accepted: ["uom"], edits: { sku: "HB-8" } },
    "row-2": { accepted: ["uom"] }
  })
})

it("the fold: a group taken back gives no row anything", () => {
  const instances: Instances = {
    own: { "row-1": { change: 3, decision: typedSku } },
    groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 6)]
  }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { sku: "HB-8" } } })
})

it("the fold: a row decided after a group keeps its whole decision; the group stays on its other rows", () => {
  const instances: Instances = {
    own: { "row-1": { change: 7, decision: ReviewDecision.make({ edits: { uom: "KG" } }) } },
    groups: [groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1", "row-2"] })], 0)]
  }
  expect(flagsOf(fold(instances))).toEqual({ "row-1": { edits: { uom: "KG" } }, "row-2": { edits: { uom: "EA" } } })
})

it("the fold: of two groups over a row the later is laid over the earlier, and its undo uncovers the earlier", () => {
  const earlier = groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1"] })], 0)
  const later = (undoneAt: number) => groupOf(8, [Part.make({ patch: typeUom("KG"), rows: ["row-1"] })], undoneAt)
  // Listed out of order on purpose: the fold orders groups by their number, not by how they are read back.
  expect(flagsOf(fold({ own: {}, groups: [later(0), earlier] }))).toEqual({ "row-1": { edits: { uom: "KG" } } })
  expect(flagsOf(fold({ own: {}, groups: [later(9), earlier] }))).toEqual({ "row-1": { edits: { uom: "EA" } } })
})

// Three distinct fields of an item stand for a row's columns: one with a proposal, one typed in, one a rule fixed. A
// saved decision names only fields, so made-up columns would be refused where the fold saves them.
const [fieldProposed, fieldTyped, fieldApplied] = fields
const why = Why.make({ basis: "the file's other rows" })
const unitFix: {
  (to: string, options: { readonly group?: string }): (column: string) => Fix
  (column: string, to: string, options: { readonly group?: string }): Fix
} = dual(3, (column: string, to: string, { group }: { readonly group?: string }): Fix =>
  Fix.make({ column, to, kind: "unit", confidence: O.none(), group: O.fromNullishOr(group), why })
)
const plainRow: {
  (line: number): (id: string) => ReviewRow
  (id: string, line: number): ReviewRow
} = dual(2, (id: string, line: number): ReviewRow =>
  ReviewRow.make({ id, line, cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" } })
)
const groupedRow: {
  (line: number, to: string): (id: string) => ReviewRow
  (id: string, line: number, to: string): ReviewRow
} = dual(3, (id: string, line: number, to: string): ReviewRow =>
  ReviewRow.make({
    id,
    line,
    cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
    standing: ReviewRow.standingOf(
      O.some(
        Problem.make({
          kind: "unit",
          answer: { kind: "fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, to, { group: "g" }) }
        })
      )
    )
  })
)

it.effect(
  "the fold equals `act` on a group only when the group's rows are split by exactly what each got",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // One press of "Set all to EA" over a group: row-1 proposed EA (accepted), row-2 proposed KG (EA typed instead).
    const rows = [groupedRow("row-1", 1, "EA"), groupedRow("row-2", 2, "KG")]
    const state: ReviewState = { decisions: HashMap.empty(), undo: [], redo: [] }
    const action: Action = { type: "chooseGroup", groupId: "g", value: "EA", except: [] }
    const unit = patchesFor({
      views: viewRows({
        columns: reviewColumns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state
      }),
      decisions: state.decisions,
      action
    })
    const acted = yield* regionTexts(
      saved(
        act({ columns: reviewColumns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows, state, action })
          .state
      )
    )
    const split = partsOf(unit)
    expect(split.length).toBe(2)
    const one: ReadonlyArray<Part> = A.map(A.take(split, 1), (part) => ({ ...part, rows: A.map(unit, (w) => w.row) }))
    const splitByPatch = yield* regionTexts(fold({ own: {}, groups: [groupOf(1, split, 0)] }))
    const onePatch = yield* regionTexts(fold({ own: {}, groups: [groupOf(1, one, 0)] }))
    expect(splitByPatch).toEqual(acted)
    expect(onePatch).not.toEqual(acted)
  })
)

// ---------------------------------------------------------------------------------------------------------------
// 2 and 3. One person on a live screen, on the messy sample
// ---------------------------------------------------------------------------------------------------------------

/** The rows the Review step gives the region for decisions, and its recheck: the app's own wiring. */
const messy = (table: StagedTable) => {
  const input = { ...noHistory, table, choices: [], storedItems: [] }
  const check = recheckRow(input)
  const recheck = (asked: { readonly row: ReviewRow; readonly cells: Readonly<Record<string, string>> }) => {
    const problem = check({ id: asked.row.id, values: asked.cells })
    const answered = asked.cells[storedChoice] === "keep" || asked.cells[storedChoice] === "replace"
    if (O.exists(problem, (open) => open.kind === "changed") && answered) return ReviewRow.problemOf(asked.row)
    return O.map(problem, (problem) => toRegionProblem(problem, { withoutRivals: false, stored: [] }))
  }
  const rows = (decisions: Readonly<Record<string, ReviewDecision>>) => {
    const server = toServerDecisions(decisions)
    return toRegionRows(review({ ...input, decisions: server }), server)
  }
  return {
    rows,
    recheck: O.some(recheck),
    first: firstDecisions({ table, choices: [], mode: ruleFixes, itemsOf: itemsOfRow })
  }
}

/**
 * How many rows, from the top of the file, a run presses row by row. Few, so the same rows are decided over and over
 * and their histories grow deep; the groups still reach every row of the file.
 */
const BUSY_ROWS = 12

/** The actions a person could press now on one row, read from what the screen shows: that row's own answers. */
const rowPresses = (views: ReadonlyArray<RowView>): ReadonlyArray<Action> =>
  A.flatMap(A.take(views, BUSY_ROWS), (view): ReadonlyArray<Action> => {
    const id = view.row.id
    const column = O.flatMap(openProblem(view), (problem) => Problem.columnOf(problem))
    return [
      ...(view.status === "needs" || view.status === "ready" ? [{ type: "leaveOut" as const, rowIds: [id] }] : []),
      ...(view.status === "out" ? [{ type: "putBack" as const, rowId: id }] : []),
      ...O.match(
        O.flatMap(openProblem(view), (problem) => Problem.fixOf(problem)),
        {
          onNone: A.empty,
          onSome: () => (view.status === "needs" ? [{ type: "accept" as const, rowIds: [id] }] : [])
        }
      ),
      ...O.match(
        O.flatMap(openProblem(view), (problem) => problem.rivals),
        { onNone: A.empty, onSome: () => [{ type: "keep" as const, rowId: id }] }
      ),
      ...O.match(column, {
        onNone: A.empty,
        onSome: (column) =>
          view.status === "needs"
            ? A.map(
                A.append(
                  A.map(
                    openProblem(view).pipe(
                      O.flatMap((problem) => Problem.choicesOf(problem)),
                      O.toArray,
                      A.flatten
                    ),
                    (choice) => choice.value
                  ),
                  "ZZZ-9999"
                ),
                (value) => ({ type: "edit" as const, rowId: id, column, value })
              )
            : []
      }),
      ...A.map(R.keys(view.marks), (marked) => ({
        type: "revert" as const,
        rowId: id,
        column: marked,
        how: "undo" as const
      }))
    ]
  })

/**
 * The actions a person could press now on several rows: three busy rows left out or their fixes accepted at once,
 * each waiting group's accept and choice (all of it, or with its first row unticked), each applied group's undo.
 */
const groupPresses = (views: ReadonlyArray<RowView>): ReadonlyArray<Action> => {
  const busy = A.take(views, BUSY_ROWS)
  const open = A.filter(busy, (view) => view.status === "needs" || view.status === "ready")
  const fixable = A.filter(
    busy,
    (view) => view.status === "needs" && O.isSome(O.flatMap(openProblem(view), (problem) => Problem.fixOf(problem)))
  )
  return [
    ...(open.length > 1 ? [{ type: "leaveOut" as const, rowIds: A.map(A.take(open, 3), (view) => view.row.id) }] : []),
    ...(fixable.length > 1
      ? [{ type: "accept" as const, rowIds: A.map(A.take(fixable, 3), (view) => view.row.id) }]
      : []),
    ...A.flatMap(waitingGroups({ kind: O.none(), views }), (group): ReadonlyArray<Action> => [
      { type: "acceptGroup", groupId: group.id, except: [] },
      { type: "acceptGroup", groupId: group.id, except: A.take(group.rowIds, 1) },
      { type: "chooseGroup", groupId: group.id, value: group.to, except: [] },
      { type: "chooseGroup", groupId: group.id, value: "ZZZ-9999", except: [] }
    ]),
    ...A.map(appliedGroups(views), (group) => ({ type: "revertGroup" as const, groupId: group.id }))
  ]
}

/**
 * The press a number picks: an undo for three in ten of them while there is a step to undo, a redo for a tenth while
 * there is one to put back, so histories grow deep and are walked back; otherwise a press on one row for four in ten
 * and one on several rows for two in ten (or the other kind, when the screen offers none of the first).
 */
const pressFor: {
  (
    history: Person["steps"],
    views: ReadonlyArray<RowView>,
    focus: ReadonlyArray<string>
  ): (pick: number) => O.Option<Action>
  (
    pick: number,
    history: Person["steps"],
    views: ReadonlyArray<RowView>,
    focus: ReadonlyArray<string>
  ): O.Option<Action>
} = dual(
  4,
  (
    pick: number,
    history: Person["steps"],
    views: ReadonlyArray<RowView>,
    focus: ReadonlyArray<string>
  ): O.Option<Action> => {
    const turn = pick % 100
    if (turn < 30 && A.isReadonlyArrayNonEmpty(history.undo)) return O.some({ type: "undo" as const })
    if (turn < 40 && A.isReadonlyArrayNonEmpty(history.redo)) return O.some({ type: "redo" as const })
    const onFocus = rowPresses(A.filter(views, (view) => A.contains(focus, view.row.id)))
    const one = A.isReadonlyArrayNonEmpty(onFocus) ? onFocus : rowPresses(views)
    const several = groupPresses(views)
    const first = turn < 80 ? one : several
    const actions = A.isReadonlyArrayNonEmpty(first) ? first : turn < 80 ? several : one
    return A.get(actions, Math.floor(pick / 100) % Math.max(actions.length, 1))
  }
)

/** What one run did, for the tests that say how far the sequences went. */
interface Walked {
  readonly apart: ReadonlyArray<string>
  readonly groupActs: number
  readonly groupUndos: number
  readonly rowActs: number
  readonly rowUndos: number
  readonly mostInForce: number
  readonly deepest: number
  /** Redos pressed and taken, and of them those that sent a DecideGroup.Command and those that sent a DecideRow.Command. */
  readonly redos: number
  readonly groupRedos: number
  readonly rowRedos: number
  /** Group acts sent, a redo's included, whose rows got more than one patch: a group of several parts. */
  readonly splitGroups: number
  /** Rows that at some moment had two or more groups in force naming them. */
  readonly stackedRows: number
  /** Group undos taken while a row the group names held a row act made after the group (N1). */
  readonly behindRowActs: number
  /** Row undos taken on a row three or more decisions deep: each brought a sealed level back. */
  readonly sealedUndos: number
  /** Presses where the reference had an answer and the fold was compared with it. */
  readonly compared: number
  /** Undos and redos the model took where the reference had no answer. */
  readonly noAnswer: number
  /** Undos the model refused, by the rejection it gave; of the GroupedAfter, those that were a row's undo. */
  readonly groupedAfter: number
  readonly notYourStep: number
  readonly rowGroupedAfter: number
  /**
   * Row acts sent from a screen with every change that the model answered "no change", recording nothing; and of them
   * those on a row a group in force covers, answered by `asItReads` (the case of C2).
   */
  readonly noChange: number
  readonly noChangeCovered: number
  /**
   * Presses sent from a screen that is behind, by what the model answered: a row act refused as GroupedSince,
   * DecidedSince, PutBackSince or NoLongerThere, or answered "no change"; a row undo refused as GroupedSince, or as
   * NotYourStep behind another person's decision over the sender's; a group act or a group's undo refused as
   * ReviewMovedOn. Each
   * recorded nothing, and the screen then caught up and sent it again. `behindCoveredOtherwise` counts the row acts
   * among them whose word on the row being covered was not what a screen with every change would say.
   */
  readonly behindGroupedSince: number
  readonly behindDecidedSince: number
  readonly behindPutBackSince: number
  readonly behindNoLongerThere: number
  readonly behindNoChange: number
  readonly behindUndoGroupedSince: number
  readonly behindUndoNotYourStep: number
  readonly behindUndoUndoneSince: number
  readonly behindCoveredOtherwise: number
  readonly behindReviewMovedOn: number
  /** Row acts from a screen behind an undo on the row it has not received, refused as UndoneSince. */
  readonly behindUndoneSince: number
  /** Group undos sent first from a screen that is behind: each refused as ReviewMovedOn, and taken once caught up. */
  readonly behindGroupUndos: number
}

/**
 * How a number sends its press: three in ten of them send every row `act` wrote, the rest only the rows it changed;
 * with two people, two in ten are sent from a screen behind the other person's last act, and two in ten from one
 * behind every act of theirs since the presser's own last change.
 */
const howFor: {
  (people: "one" | "two"): (pick: number) => How
  (pick: number, people: "one" | "two"): How
} = dual(2, (pick: number, people: "one" | "two"): How => ({
  redo: "same",
  rows: Math.floor(pick / 1000) % 10 < 3 ? "written" : "changed",
  screen:
    people === "one" || Math.floor(pick / 10_000) % 10 >= 4
      ? Screen.Enum.live
      : Math.floor(pick / 10_000) % 10 < 2
        ? Screen.Enum.behindOne
        : Screen.Enum.behindAll
}))

/**
 * Presses one seeded sequence on the messy sample, sends it, runs the story and folds every reading. With one person
 * every press is Dana's; with two, the top half of the numbers are Ana's presses, each on her own screen. Which rows a
 * press from a screen that is behind decides, and what it decides, is worked out on the shared map like any other;
 * what its command says of them is that screen's own, as it was before the other person's acts it has not received:
 * what it saw (`sawGroup`, `saw`, `sawUndone`, `seen`), and for a row's act whether a group covers the row and
 * whether the press leaves it reading as it reads (`covered`, `asItReads`). The model refuses it or answers "no
 * change", nothing is recorded, and the screen catches up and sends it again.
 * `touching` is the reference's: which steps count as naming a row.
 */
const walkStart: { readonly people: "one" | "two"; readonly touching: "named" | "changed" } = {
  people: "one",
  touching: "named"
}

interface WalkOptions {
  readonly picks: ReadonlyArray<number>
  readonly checkpoint?: number
  readonly people: "one" | "two"
  readonly touching: "named" | "changed"
}

const walk: {
  (options: WalkOptions): (table: StagedTable) => Effect.Effect<Walked, StoryFailure>
  (table: StagedTable, options: WalkOptions): Effect.Effect<Walked, StoryFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (
    table: StagedTable,
    { picks, people, touching, checkpoint }: WalkOptions
  ): Effect.fn.Return<Walked, StoryFailure> {
    const screen = messy(table)
    // With rule fixes in force a review starts with no decision, as every row of the model does.
    expect(screen.first).toEqual({})
    const side = modelSide({ rows: table.rows.length, rowIds: A.map(screen.rows({}), (row) => row.id), first: dana })
    const live = liveReview({ side, rows: screen.rows, recheck: screen.recheck, touching })
    let groupActs = 0
    let groupUndos = 0
    let rowActs = 0
    let rowUndos = 0
    let mostInForce = 0
    let deepest = 0
    let redos = 0
    let groupRedos = 0
    let rowRedos = 0
    let splitGroups = 0
    let stackedRows: ReadonlyArray<string> = []
    let noAnswer = 0
    let groupedAfter = 0
    let notYourStep = 0
    const refused: Array<string> = []
    const countAnswer = ({ kind, answer, undid }: Pick<Pressed, "kind" | "answer" | "undid">): void => {
      // One person's history is walked back in order: every undo and redo has an answer, and none is refused.
      if (people === "one" && (!answer || undid !== "taken")) refused.push(`${kind}: answer ${answer}, ${undid}`)
      if (!answer && Undid.is.taken(undid)) noAnswer += 1
      if (Undid.is.GroupedAfter(undid)) groupedAfter += 1
      if (Undid.is.NotYourStep(undid)) notYourStep += 1
    }
    // The rows the other person's last press wrote or took back: with two people, two numbers in five press on one of
    // them when they press on one row, so presses meet on the same rows (a row act under a group just made, a group
    // taken back behind it, a press from a screen behind an act on its row).
    let last: { readonly by: string; readonly rows: ReadonlyArray<string> } = { by: "", rows: [] }
    for (const pick of picks) {
      const actor = people === "two" && pick >= 500_000 ? ana : dana
      const following = people === "two" && last.by !== actor.memberId && Math.floor(pick / 100_000) % 5 < 2
      const press = pressFor(pick, live.history(actor), live.look().views, following ? last.rows : [])
      yield* O.match(press, {
        onNone: () => Effect.void,
        onSome: Effect.fnUntraced(function* (selected): Effect.fn.Return<void, never> {
          const { kind, sent, answer, undid, rows } = yield* live.press(actor, {
            action: selected,
            how: howFor(pick, people)
          })
          if (A.isReadonlyArrayNonEmpty(rows)) last = { by: actor.memberId, rows }
          countAnswer({ kind, answer, undid })
          if (undid !== "taken") return
          if (kind === "redo") redos += 1
          Sent.match(sent, {
            Nothing: () => undefined,
            RowAct: () => {
              if (kind === "undo") {
                rowUndos += 1
                return
              }
              rowActs += 1
              if (kind === "redo") rowRedos += 1
            },
            GroupAct: ({ step }) => {
              if (kind === "undo") {
                groupUndos += 1
                return
              }
              groupActs += 1
              if (kind === "redo") groupRedos += 1
              if (side.partsIn(step) > 1) splitGroups += 1
            }
          })
          const now = side.depth()
          mostInForce = Math.max(mostInForce, now.inForce)
          deepest = Math.max(deepest, now.deepest)
          stackedRows = A.union(stackedRows, now.stacked)
        })
      })
    }
    const folded = yield* verdict(side, live.expected)
    const screened = yield* O.match(O.fromUndefinedOr(checkpoint), {
      onNone: () => Effect.succeed(A.empty<string>()),
      onSome: (pick) => Effect.scoped(screenReads({ side, table, pick }))
    })
    const apart = [...live.apart, ...side.odd, ...refused, ...folded, ...screened]
    const compared = A.filter(live.expected, O.isSome).length
    const walked: Walked = {
      apart,
      groupActs,
      groupUndos,
      rowActs,
      rowUndos,
      mostInForce,
      deepest,
      redos,
      groupRedos,
      rowRedos,
      splitGroups,
      stackedRows: stackedRows.length,
      ...side.reached(),
      compared,
      noAnswer,
      groupedAfter,
      notYourStep
    }
    return walked
  })
)

/**
 * The numbers that pick each press of one run, and how many of them the run presses: sixty to ninety. The array's own
 * generator gives as many entries as its smallest length allows (its size is at most ten), so its length is fixed at
 * ninety and a length drawn on its own takes that many from the front.
 */
const Picks = S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 999_999 }))).check(
  S.isMinLength(90),
  S.isMaxLength(90)
)
const Presses = S.Int.check(S.isBetween({ minimum: 60, maximum: 90 }))
const SEED = 20261122
const RUNS = 25

it.effect.prop(
  "a member resumes the same review from a generated stream cursor",
  { picks: Picks, checkpoint: S.Natural },
  Effect.fnUntraced(function* ({ picks, checkpoint }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, {
      picks: A.take(picks, 16),
      people: "two",
      touching: "changed",
      checkpoint
    })
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: 12, seed: 20261130 }, timeout: 240_000 }
)

/** What the runs of one property did, added up: the most in force and the deepest are the most any run reached. */
type Tally = Omit<Walked, "apart">
const nothingYet: Tally = {
  groupActs: 0,
  groupUndos: 0,
  rowActs: 0,
  rowUndos: 0,
  mostInForce: 0,
  deepest: 0,
  redos: 0,
  groupRedos: 0,
  rowRedos: 0,
  splitGroups: 0,
  stackedRows: 0,
  behindRowActs: 0,
  sealedUndos: 0,
  compared: 0,
  noAnswer: 0,
  groupedAfter: 0,
  notYourStep: 0,
  rowGroupedAfter: 0,
  noChange: 0,
  noChangeCovered: 0,
  behindGroupedSince: 0,
  behindDecidedSince: 0,
  behindPutBackSince: 0,
  behindNoLongerThere: 0,
  behindNoChange: 0,
  behindUndoGroupedSince: 0,
  behindUndoNotYourStep: 0,
  behindUndoUndoneSince: 0,
  behindCoveredOtherwise: 0,
  behindReviewMovedOn: 0,
  behindUndoneSince: 0,
  behindGroupUndos: 0
}
const addUp: {
  (walked: Walked): (tally: Tally) => Tally
  (tally: Tally, walked: Walked): Tally
} = dual(2, (tally: Tally, walked: Walked): Tally =>
  R.map(tally, (n, key) => (key === "mostInForce" || key === "deepest" ? Math.max(n, walked[key]) : n + walked[key]))
)

// The run is the same on every machine: a fixed seed and a fixed run count give the same sequences, and nothing in a
// walk reads the clock or races. So each tally below is the number the seed gives, asserted exactly.

let runs = 0
let tally = nothingYet
let shortest = 90
let longest = 60

it.effect.prop(
  "one person on a live screen: after every press the fold of the model's instances is what `act` holds",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), ...walkStart })
    runs += 1
    shortest = Math.min(shortest, presses)
    longest = Math.max(longest, presses)
    tally = addUp(tally, walked)
    // The translation matches `act` at every press, and the model took every command (the story fails on a
    // rejection and on an event no step names).
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("the sequences sent many group acts, took many of them back, and stacked groups and decisions deep", () => {
  expect(runs).toBe(RUNS)
  // The runs pressed from 60 to 89 numbers each: the lengths vary, as the generator says.
  expect([shortest, longest]).toEqual([60, 89])
  // 482 group acts sent (a redo of one is a new one) and 365 taken back by UndoGroup.Command; 515 row acts and 377 row
  // undos. A keep is a row act: it writes the kept row alone.
  expect(tally.groupActs).toBe(482)
  expect(tally.groupUndos).toBe(365)
  expect(tally.rowActs).toBe(515)
  expect(tally.rowUndos).toBe(377)
  // 93 redos pressed: 46 sent a DecideGroup.Command and 47 a DecideRow.Command, so a redo of each kind was a new act of its kind.
  expect(tally.redos).toBe(93)
  expect(tally.groupRedos).toBe(46)
  expect(tally.rowRedos).toBe(47)
  // 19 group acts whose rows got different patches, the case the file's sentence rests on; fifteen groups in force at
  // once, and 67 rows two or more of them named at the same moment.
  expect(tally.splitGroups).toBe(19)
  expect(tally.mostInForce).toBe(15)
  expect(tally.stackedRows).toBe(67)
  // Four decisions deep on one row, and 13 row undos that brought a sealed level back.
  expect(tally.deepest).toBe(4)
  expect(tally.sealedUndos).toBe(13)
  expect(tally.compared).toBe(1808)
  // 3 row acts sent with every row `act` wrote that left their row as it was: the model answered "no change" and
  // recorded nothing. None was on a row a group covers.
  expect(tally.noChange).toBe(3)
  expect(tally.noChangeCovered).toBe(0)
  // Not reached by one person: a group undone behind a later row act on its rows (N1). One history is walked back in
  // order, so the row act is taken back before the group is. Nor any refusal, nor a screen that is behind.
  expect(tally.behindRowActs).toBe(0)
  expect(tally.groupedAfter + tally.notYourStep + tally.noAnswer).toBe(0)
})

// ---------------------------------------------------------------------------------------------------------------
// 4. Two people on live screens
// ---------------------------------------------------------------------------------------------------------------

let twoRuns = 0
let twoTally = nothingYet

it.effect.prop(
  "two people, some presses from a screen that is behind: where `act` has an answer the fold is what it holds, and a refusal is the one the model's checks give",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), ...walkStart, people: "two" })
    twoRuns += 1
    twoTally = addUp(twoTally, walked)
    // The story names each refusal exactly (GroupedAfter with the group in force, NotYourStep, and for a screen
    // that is behind GroupedSince, DecidedSince or PutBackSince with whose decision is there, NoLongerThere,
    // UndoneSince with whose undo it was, ReviewMovedOn with the last change), asserts nothing new on the row, the
    // group and the import after each, and fails on any other rejection, and on an act it refused that was not
    // foreseen.
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people met every case: compared presses, no-answer undos, refusals, presses from a screen behind", () => {
  expect(twoRuns).toBe(RUNS)
  // 1,578 presses compared with `act`; 461 group acts sent and 144 taken back; 561 row acts and 327 row undos.
  expect(twoTally.compared).toBe(1578)
  expect(twoTally.groupActs).toBe(461)
  expect(twoTally.groupUndos).toBe(144)
  expect(twoTally.rowActs).toBe(561)
  expect(twoTally.rowUndos).toBe(327)
  // 121 redos pressed: 18 sent a DecideGroup.Command, 95 a DecideRow.Command, and 8 sent nothing (the rows already held what the
  // undone unit gives them, after the other person's presses).
  expect(twoTally.redos).toBe(121)
  expect(twoTally.groupRedos).toBe(18)
  expect(twoTally.rowRedos).toBe(95)
  // 26 group acts of several parts; 23 groups in force at once, and 100 rows named by two or more at one moment.
  expect(twoTally.splitGroups).toBe(26)
  expect(twoTally.mostInForce).toBe(23)
  expect(twoTally.stackedRows).toBe(100)
  // 6 groups undone behind a later row act on their rows (N1): the reference had no answer there, so the model's map
  // was adopted, not compared. Eight decisions deep, and 13 row undos that brought a sealed level back.
  expect(twoTally.behindRowActs).toBe(6)
  expect(twoTally.deepest).toBe(8)
  expect(twoTally.sealedUndos).toBe(13)
  // 21 undos or redos the model took where `act` had no answer (a row named since by someone); 189 undos refused as
  // GroupedAfter, 7 of them a row's undo under a later group in force (Dana's decision, Ana's group over the row,
  // Dana's undo), the rest a group's; and 20 undos refused as NotYourStep.
  expect(twoTally.noAnswer).toBe(21)
  expect(twoTally.groupedAfter).toBe(189)
  expect(twoTally.rowGroupedAfter).toBe(7)
  expect(twoTally.notYourStep).toBe(20)
  // 6 row acts the model answered "no change", recording nothing; 1 of them on a row a group covers (`asItReads`).
  expect(twoTally.noChange).toBe(6)
  expect(twoTally.noChangeCovered).toBe(1)
  // Presses from a screen behind the other person's acts, each answered with nothing recorded before the screen
  // caught up: row acts refused as GroupedSince 65 times, DecidedSince 15, PutBackSince 1, NoLongerThere 6 and
  // UndoneSince 2, and answered "no change" 2 (the same text the row holds, no group since); row undos refused as
  // GroupedSince 58; group acts refused as ReviewMovedOn 27. 26 group undos were sent first from a screen that is
  // behind and refused as ReviewMovedOn, then taken from one that had every change.
  expect(twoTally.behindGroupedSince).toBe(65)
  expect(twoTally.behindDecidedSince).toBe(15)
  expect(twoTally.behindPutBackSince).toBe(1)
  expect(twoTally.behindNoLongerThere).toBe(6)
  expect(twoTally.behindUndoneSince).toBe(2)
  expect(twoTally.behindNoChange).toBe(2)
  expect(twoTally.behindUndoGroupedSince).toBe(58)
  // 7 row undos from a screen that has every group act and not the other person's decision over the sender's on
  // that row, refused as NotYourStep. Of the row acts from a screen behind, 15 said of the row being covered what a
  // screen with every change would not: the word is the stale screen's own.
  expect(twoTally.behindUndoNotYourStep).toBe(7)
  // None from behind an undo on the row: the seed does not reach it (another person decides over the sender's
  // decision and takes that back, both unseen, before the sender's undo). The test "a row's undo from a screen that
  // has not received an undo on the row is held" sends it.
  expect(twoTally.behindUndoUndoneSince).toBe(0)
  expect(twoTally.behindCoveredOtherwise).toBe(15)
  expect(twoTally.behindReviewMovedOn).toBe(27)
  expect(twoTally.behindGroupUndos).toBe(26)
})

/*
 * Under the reference's touching "named", a press that writes a row without changing it still names the row, so a
 * later undo over it has no answer and the reference takes the model's map. Under "changed" only a step that changed
 * a row names it, and the undo keeps its answer. Both properties send every row `act` wrote for three presses in ten
 * and only the rows a press changed for the rest, and compare every press that has an answer.
 *
 * Before the model answered a covered row's no-change press "no change" (`asItReads`, Benjamin, 2026-11-22: "No
 * change, Ana's undo applies"), the two translations differed: at 200 runs with this seed, "every row `act` wrote"
 * failed at run 169, a group's typed value kept past its undo by a covered row's no-change act, as in C2. Now the
 * model records nothing for such a press, and the hand-written C2 test shows both translations agreeing on it. These
 * runs reach it too: two covered rows' no-change presses sent with every row `act` wrote (`noChangeCovered`), each
 * answered with nothing recorded, and the fold agreed with `act` after them. 25 runs.
 */
let changedRuns = 0
let changedTally = nothingYet

it.effect.prop(
  "two people, some presses from a screen that is behind, a step naming a row only when it changed it: where `act` has an answer the fold is what it holds",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), people: "two", touching: "changed" })
    changedRuns += 1
    changedTally = addUp(changedTally, walked)
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people, a step naming a row only when it changed it: compared presses, no-answer presses and refusals", () => {
  expect(changedRuns).toBe(RUNS)
  // The same sequences as the property above, so the same presses; at this seed the two references also meet the same
  // presses with an answer (1,578) and without one (21), and every other tally is the same.
  const { compared, noAnswer, ...rest } = changedTally
  const { compared: twoCompared, noAnswer: twoNoAnswer, ...twoRest } = twoTally
  expect([compared, noAnswer]).toEqual([1578, 21])
  expect([twoCompared, twoNoAnswer]).toEqual([1578, 21])
  expect(rest).toEqual(twoRest)
})

interface TwoScreenOptions {
  readonly presses: ReadonlyArray<readonly [Actor, Action]>
  readonly how: How
  readonly touching: "named" | "changed"
}

interface TwoScreenResult {
  readonly translation: ReadonlyArray<string>
  readonly answered: boolean
  readonly last: ReadonlyArray<string>
  readonly folded: Readonly<Record<string, DecisionFlags.Encoded>>
  readonly groups: ReadonlyArray<GroupUnit>
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Why the translation is what it is: the counterexamples, each in its smallest form
// ---------------------------------------------------------------------------------------------------------------

/** Two people on live screens over hand-made rows: the presses, then the fold of the last reading beside `act`. */
const twoOn: {
  (options: TwoScreenOptions): (rows: ReadonlyArray<ReviewRow>) => Effect.Effect<TwoScreenResult, StoryFailure>
  (rows: ReadonlyArray<ReviewRow>, options: TwoScreenOptions): Effect.Effect<TwoScreenResult, StoryFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (
    rows: ReadonlyArray<ReviewRow>,
    { presses, how, touching }: TwoScreenOptions
  ): Effect.fn.Return<TwoScreenResult, StoryFailure> {
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching })
    for (const [actor, action] of presses) yield* live.press(actor, { action, how })
    const apart = yield* verdict(side, live.expected)
    // The instances read back from the model after the last press, once the story has run: not the test's own record.
    const read = yield* A.last(side.readings).pipe(Effect.fromOption, Effect.orDie)
    const instances = yield* decoded(read)
    return {
      translation: live.apart,
      answered: O.exists(A.last(live.expected), O.isSome),
      last: A.filter(apart, (line) => Str.startsWith(`press ${presses.length - 1},`)(line)),
      // What each row reads as on the model after the last press, and each group act as the model holds it.
      folded: flagsOf(fold(instances)),
      groups: instances.groups
    }
  })
)

it.effect(
  "C1: a redo is the undone unit's own rows and patches; pressing the action again reaches a row it never had",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [plainRow("row-1", 1), plainRow("row-2", 2)]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [ana, { type: "leaveOut", rowIds: ["row-1"] }],
      // row-1 is out already: Dana's press writes row-2 only.
      [dana, { type: "leaveOut", rowIds: ["row-1", "row-2"] }],
      [dana, { type: "undo" }],
      [ana, { type: "undo" }],
      // `act`'s redo leaves row-2 out again, and row-1 stays in, as Ana put it back.
      [dana, { type: "redo" }]
    ]
    const again = yield* twoOn(rows, { presses, how: { ...right, redo: "again" }, touching: walkStart.touching })
    expect(again.last).toEqual([`press 4, row-1: the fold {"out":true}, act {}`])
    const same = yield* twoOn(rows, { presses, how: right, touching: walkStart.touching })
    expect(same.last).toEqual([])
    for (const run of [again, same]) {
      expect(run.answered).toBe(true)
      expect(run.translation).toEqual([])
    }
  })
)

it.effect(
  "a group undone after the first read reveals the row's own decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const rows = [plainRow("row-1", 1), plainRow("row-2", 2)]
    const side = modelSide({ rows: table.rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    yield* live.press(dana, {
      action: { type: "edit", rowId: "row-1", column: fieldTyped, value: "KG" },
      how: right
    })
    yield* live.press(ana, { action: { type: "leaveOut", rowIds: ["row-1", "row-2"] }, how: right })
    yield* live.press(ana, { action: { type: "undo" }, how: right })
    const apart = yield* verdict(side, live.expected)
    const replay = yield* Effect.scoped(screenReads({ side, table, pick: 2 }))
    expect(apart).toEqual([])
    expect(replay).toEqual([])
  })
)

// Where the model and today's `act` part on purpose (Benjamin, 2026-11-22: "Row 14 stays whole"). A group is taken
// back; a row someone decided after it keeps that person's whole decision, the group's effect included, and the
// screen names it. Today's `act` would instead put back what the row held before the group, and lose the later
// decision. The model is what was chosen: the review region's `act` is what changes, at the move that puts the
// review on the model. So the property compares only where one shared history has an answer, and here it has none.
it.effect(
  "row 14 stays whole: a group taken back leaves a row decided since as its decider made it, the group's effect included",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [
      ReviewRow.make({
        id: "row-14",
        line: 14,
        cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
        standing: ReviewRow.standingOf(
          O.some(
            Problem.make({
              kind: "unit",
              answer: { kind: "fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, "X", { group: "g" }) }
            })
          )
        )
      })
    ]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [ana, { type: "acceptGroup", groupId: "g", except: [] }],
      [dana, { type: "edit", rowId: "row-14", column: fieldTyped, value: "KG" }],
      [ana, { type: "undo" }]
    ]
    const run = yield* twoOn(rows, { presses, how: right, touching: walkStart.touching })
    // Ana's undo took the group out of force on the model (change 3), and the group's accept stays on row 14,
    // inside the decision Dana made over it.
    expect(A.map(run.groups, (group) => ({ change: group.change, undoneAt: group.undoneAt }))).toEqual([
      { change: 1, undoneAt: 3 }
    ])
    expect(run.folded).toEqual({ "row-14": { accepted: [fieldProposed], edits: { [fieldTyped]: "KG" } } })
    // One shared history has no answer: its undo would write Ana's step over Dana's later decision.
    expect(run.answered).toBe(false)
    expect(run.translation).toEqual([])
  })
)

// By the rule on a press from a screen that is behind (2026-11-22). Dana types in row-1, Ana types over it and takes
// that back: row-1 holds Dana's value again, as Dana's screen shows it, though her screen has neither of Ana's acts.
// Her undo is sent first from that screen and refused `UndoneSince`, naming Ana's undo, with nothing recorded; then
// from a screen that has it, and taken.
it.effect(
  "a row's undo from a screen that has not received an undo on the row is held, and taken once it has",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [groupedRow("row-1", 1, "EA")]
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    yield* live.press(dana, { action: { type: "edit", rowId: "row-1", column: fieldTyped, value: "KG" }, how: right })
    yield* live.press(ana, { action: { type: "edit", rowId: "row-1", column: fieldTyped, value: "LB" }, how: right })
    const anas = yield* live.press(ana, { action: { type: "undo" }, how: right })
    const danas = yield* live.press(dana, { action: { type: "undo" }, how: { ...right, screen: "behindAll" } })
    // The story asserts the refusal, UndoneSince naming Ana and the change her undo took back, and nothing new on
    // row-1 or the import, before the same undo sent with what the row holds is taken.
    const apart = yield* verdict(side, live.expected)
    expect([anas.undid, danas.undid]).toEqual(["taken", "taken"])
    expect(side.reached().behindUndoUndoneSince).toBe(1)
    expect(side.reached().behindUndoNotYourStep).toBe(0)
    const read = yield* A.get(side.readings, 3).pipe(Effect.fromOption, Effect.orDie, Effect.flatMap(decoded))
    expect(flagsOf(fold(read))).toEqual({})
    expect(apart).toEqual([])
  })
)
// A row's undo from under a later group (2026-11-22, by the rule on a press from a screen that is behind). Dana's
// decision on a row was drawn on Ana's screen when Ana's group act covered it, so taking it back from under the group
// would change what that group was made over: it is refused, naming the group in force, and nothing is recorded.
// Today's `act` differs here: it takes Dana's step back at once and puts the row back to what it held before her step,
// so the group's effect goes from that row while its other rows keep it. The reference does not apply a refused undo:
// the map stays as it is, and the person's step stays on their history for the press after the group is taken back.
it.effect(
  "a row's undo under a later group is refused naming the group, and taken once the group is taken back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [groupedRow("row-1", 1, "EA"), groupedRow("row-2", 2, "EA")]
    const side = modelSide({ rows: rows.length, rowIds: A.map(rows, (row) => row.id), first: dana })
    const live = liveReview({ side, rows: () => rows, recheck: O.none(), touching: walkStart.touching })
    const changeOf = (sent: Sent): number =>
      Sent.match(sent, { Nothing: () => 0, RowAct: ({ change }) => change, GroupAct: ({ change }) => change })
    // Dana types KG in row-1; Ana then sets the whole group to its proposal, row-1 included.
    const typed = yield* live.press(dana, {
      action: { type: "edit", rowId: "row-1", column: fieldTyped, value: "KG" },
      how: right
    })
    const grouped = yield* live.press(ana, { action: { type: "acceptGroup", groupId: "g", except: [] }, how: right })
    const refused = yield* live.press(dana, { action: { type: "undo" }, how: right })
    const groupUndone = yield* live.press(ana, { action: { type: "undo" }, how: right })
    const taken = yield* live.press(dana, { action: { type: "undo" }, how: right })
    // The story asserts the refusal, GroupedAfter naming Ana's group, and nothing new on row-1 or the import.
    const apart = yield* verdict(side, live.expected)
    expect(changeOf(typed.sent)).toBe(1)
    expect(changeOf(grouped.sent)).toBe(2)
    expect([refused.undid, groupUndone.undid, taken.undid]).toEqual(["GroupedAfter", "taken", "taken"])
    const readAt = (press: number) =>
      A.get(side.readings, press).pipe(Effect.fromOption, Effect.orDie, Effect.flatMap(decoded))
    const groupedIn = yield* readAt(1)
    const refusedIn = yield* readAt(2)
    // After the refusal row-1 still reads through Ana's group, Dana's typed value under it, as before the press.
    expect(flagsOf(fold(refusedIn))).toEqual({
      "row-1": { accepted: [fieldProposed], edits: { [fieldTyped]: "KG" } },
      "row-2": { accepted: [fieldProposed] }
    })
    expect(flagsOf(fold(refusedIn))).toEqual(flagsOf(fold(groupedIn)))
    // Once the group is taken back, the same undo is taken: row-1 holds nothing, and `act` says the same.
    const takenIn = yield* readAt(4)
    expect(flagsOf(fold(takenIn))).toEqual({})
    assertSome(
      O.map(O.flatten(A.get(live.expected, 4)), () => true),
      true
    )
    expect(apart).toEqual([])
    expect(live.apart).toEqual([])
  })
)

it.effect(
  "C2: a covered row's press that changes nothing is no change, so a group's undo takes its effect back, whatever rows are sent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const rows = [
      ReviewRow.make({
        id: "row-1",
        line: 1,
        cells: { [fieldProposed]: "x", [fieldTyped]: "x", [fieldApplied]: "x" },
        applied: [unitFix(fieldApplied, "X", {})],
        standing: ReviewRow.standingOf(
          O.some(
            Problem.make({
              kind: "unit",
              answer: { kind: "fix", column: O.some(fieldProposed), fix: unitFix(fieldProposed, "X", { group: "g" }) }
            })
          )
        )
      })
    ]
    const presses: ReadonlyArray<readonly [Actor, Action]> = [
      [dana, { type: "revert", rowId: "row-1", column: fieldApplied, how: "undo" }],
      [ana, { type: "acceptGroup", groupId: "g", except: [] }],
      // The applied field is undone already: the press leaves row-1 as it is.
      [dana, { type: "revert", rowId: "row-1", column: fieldApplied, how: "undo" }],
      // `act` puts back what Ana's step held: the applied field undone, nothing accepted.
      [ana, { type: "undo" }]
    ]
    // As C2 was first found: a step counts as naming a row only when it changed it, so Ana's undo has an answer.
    // Dana's second press leaves row-1 reading as it reads through Ana's group: the screen says so (`asItReads`),
    // the model records nothing, and Ana's undo leaves the applied field undone and nothing accepted, as `act`
    // does. Before that answer the model recorded the press as Dana's whole decision, and the fold kept Ana's
    // accept: the proposed field accepted and the applied one undone, where `act` had only the applied one undone.
    const written = yield* twoOn(rows, { presses, how: { ...right, rows: "written" }, touching: "changed" })
    expect(written.last).toEqual([])
    const changed = yield* twoOn(rows, { presses, how: right, touching: "changed" })
    expect(changed.last).toEqual([])
    for (const run of [written, changed]) {
      expect(run.answered).toBe(true)
      expect(run.translation).toEqual([])
    }
  })
)
