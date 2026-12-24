/**
 * What the fold tests share: the model in memory under `Story`, the translation of a screen's presses into the model's
 * commands, a walk of seeded presses by one or two people with `act` as the reference, and the tallies a walk keeps.
 * Each long property runs independently so the test runner can schedule them in parallel.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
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
import { suggestionPassMemory } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { ActStandingFromUndoneAt } from "@inventory/catalog-domain/values/ActStanding.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { Level, noLevel, seal } from "@inventory/catalog-domain/values/Level.value"
import { storedChoice } from "@inventory/catalog-web/Review/ImportReview.data"
import {
  regionRivalGroups,
  toRegionDecisions,
  toRegionProblem,
  toRegionRows,
  toServerDecisions
} from "@inventory/catalog-web/Review/ImportReview.rules"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"
import { act, changedOf } from "@inventory/review/Draft/Act.rules"
import { appliedGroups } from "@inventory/review/Draft/Counts.rules"
import { saved } from "@inventory/review/Draft/DraftStart.rules"
import { columnFor } from "@inventory/review/Draft/DraftWords.rules"
import { waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { isTypedMark } from "@inventory/review/Draft/values/CellMark.value"
import { toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { isLeftOut } from "@inventory/review/Draft/values/RowPlace.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import type { UndoStep } from "@inventory/review/Draft/values/UndoStep.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { $I } from "../../src/internal/identity.ts"
import { modelWorld } from "./modelWorld.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
export const reviewColumns: ReadonlyArray<ReviewColumn> = []

// ---------------------------------------------------------------------------------------------------------------
// What a group act does to one row, and the fold
// ---------------------------------------------------------------------------------------------------------------

// The patch, a group's two texts and the fold itself are the model's (`@inventory/catalog-domain/ReviewFold`), on the
// contract's `RowDecision`. This file holds the screen's decisions as the region does (`ReviewDecision`), so each call
// crosses with the two functions the Review step crosses with (`toServerDecisions`, `toRegionDecisions`), and two
// decisions are the same when the server holds them as the same: a decision holds a field once, as accepted or as
// undone, where the region can list a field under both.
export type GroupUnit = ReviewFold.GroupUnit
export const { GroupUnit } = ReviewFold

const undecided = ReviewDecision.make({})

/** One decision as the server holds it. */
const toServer = (decision: ReviewDecision): RowDecision =>
  O.getOrThrow(R.get(toServerDecisions({ row: decision }), "row"))
/** One decision as the region holds it. */
const toRegion = (decision: RowDecision): ReviewDecision =>
  O.getOrThrow(R.get(toRegionDecisions({ row: decision }), "row"))
const sameDecision: {
  (other: ReviewDecision): (one: ReviewDecision) => boolean
  (one: ReviewDecision, other: ReviewDecision): boolean
} = dual(2, (one: ReviewDecision, other: ReviewDecision): boolean =>
  RowDecision.equivalence(toServer(one), toServer(other))
)

/** A value typed in a column, as the model's patch: the answer for a stored item is a patch of its own. */
const typedIn: {
  (value: string): (column: string) => Patch
  (column: string, value: string): Patch
} = dual(2, (column: string, value: string): Patch =>
  column === storedChoice && (value === "keep" || value === "replace")
    ? Patch.cases.Stored.make({ kind: "Stored", choice: value === "keep" ? "Keep" : "Replace" })
    : Patch.cases.Edit.make({ kind: "Edit", column, value })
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
  }).pipe($I.annotate("LastUndo", { description: "A staged row's complete last-undo comparison" }))
) {}

/** One patch on a row's decision, as the model lays it. */
const applyPatch: {
  (patch: Patch): (before: O.Option<ReviewDecision>) => ReviewDecision
  (before: O.Option<ReviewDecision>, patch: Patch): ReviewDecision
} = dual(2, (before: O.Option<ReviewDecision>, patch: Patch): ReviewDecision =>
  before.pipe(O.map(toServer), ReviewFold.applyPatch(patch), toRegion)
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
export interface Instances {
  readonly own: R.ReadonlyRecord<string, Own>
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
export const fold = (instances: Instances): R.ReadonlyRecord<string, ReviewDecision> =>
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
export const patchesFor = (input: {
  readonly views: ReadonlyArray<RowView>
  readonly decisions: HashMap.HashMap<string, ReviewDecision>
  readonly action: Action
}): Unit => {
  const byId = R.fromIterableBy(input.views, (view) => view.row.id)
  const decisionOf = (row: string): O.Option<ReviewDecision> => HashMap.get(input.decisions, row)
  const accept = (view: RowView): O.Option<Patch> =>
    O.liftPredicate(view, (view) => view.status === "Needs").pipe(
      O.flatMap((view) => O.flatMap(RowView.openProblem(view), (problem) => Problem.fixOf(problem))),
      O.map((fix) =>
        Patch.cases.Accept.make({
          kind: "Accept",
          column: fix.column,
          lift: A.some(view.row.applied, (applied) => applied.column === fix.column)
        })
      )
    )
  const each: {
    (patchOf: (view: RowView) => O.Option<Patch>): (rows: ReadonlyArray<string>) => Unit
    (rows: ReadonlyArray<string>, patchOf: (view: RowView) => O.Option<Patch>): Unit
  } = dual(2, (rows: ReadonlyArray<string>, patchOf: (view: RowView) => O.Option<Patch>): Unit =>
    A.getSomes(
      A.map(rows, (row) =>
        R.get(byId, row).pipe(
          O.flatMap(patchOf),
          O.map((patch): Written => ({ row, patch }))
        )
      )
    )
  )
  const waiting = waitingGroups({ kind: O.none(), views: input.views })
  // The rows of the waiting group a press on a group names, less those it excepts, each given the patch `patchOf`
  // gives it in that group; a group no longer waiting writes nothing.
  const onGroup = (press: {
    readonly groupId: string
    readonly except: ReadonlyArray<string> | undefined
    readonly patchOf: (group: (typeof waiting)[number]) => (view: RowView) => O.Option<Patch>
  }): Unit =>
    O.match(
      A.findFirst(waiting, (group) => group.id === press.groupId),
      {
        onNone: A.empty,
        onSome: (group) =>
          each(
            A.filter(
              group.rowIds,
              (row) => !O.exists(O.fromUndefinedOr(press.except), (excluded) => A.contains(excluded, row))
            ),
            press.patchOf(group)
          )
      }
    )
  const leaving = Patch.cases.LeaveOut.make({ kind: "LeaveOut" })
  const candidates = Action.match(input.action, {
    Undo: (): Unit => A.empty(),
    Redo: (): Unit => A.empty(),
    Accept: ({ rowIds }) => each(rowIds, accept),
    AcceptGroup: ({ groupId, except }) => onGroup({ groupId, except, patchOf: () => accept }),
    ChooseGroup: ({ groupId, value, except }) =>
      onGroup({
        groupId,
        except,
        patchOf: (group) => (view) => {
          const fix = O.flatMap(RowView.openProblem(view), (problem) => Problem.fixOf(problem))
          if (O.exists(fix, (fix) => value === fix.to)) return accept(view)
          const column = O.match(fix, { onNone: () => group.column, onSome: (fix) => columnFor(fix, value) })
          return O.some(typedIn(column, value))
        }
      }),
    Keep: ({ rowId }) =>
      each([rowId], (view) =>
        view.status === "Needs"
          ? RowView.openProblem(view).pipe(
              O.flatMap((problem) => problem.rivals),
              O.map(() => Patch.cases.Keep.make({ kind: "Keep" }))
            )
          : O.none()
      ),
    LeaveOut: ({ rowIds }) =>
      each(rowIds, (view) =>
        O.liftPredicate(leaving, () => view.status !== "Out" && view.status !== "Stored" && view.status !== "Cannot")
      ),
    PutBack: ({ rowId }) =>
      decisionOf(rowId).pipe(
        O.filter((decision) => isLeftOut(decision.place)),
        O.map(() => ({
          row: rowId,
          patch: Patch.cases.PutBack.make({ kind: "PutBack" })
        })),
        O.toArray
      ),
    Edit: ({ rowId, column, value }) =>
      each([rowId], (view) =>
        view.status === "Stored" || view.status === "Cannot" ? O.none() : O.some(typedIn(column, value))
      ),
    Revert: ({ rowId, column }) =>
      each([rowId], (view) =>
        R.get(view.marks, column).pipe(
          O.filter((mark) => !isTypedMark(mark) && view.status !== "Stored"),
          O.map(() => Patch.cases.Revert.make({ kind: "Revert", column }))
        )
      ),
    RevertGroup: ({ groupId }) =>
      O.match(
        A.findFirst(appliedGroups(input.views), (group) => group.id === groupId),
        {
          onNone: A.empty,
          onSome: (group) =>
            A.map(group.rowIds, (row) => ({
              row,
              patch: Patch.cases.Revert.make({ kind: "Revert", column: group.column })
            }))
        }
      )
  })
  const order = A.dedupe(A.map(candidates, (entry) => entry.row))
  const patches = R.fromIterableWith(candidates, ({ row, patch }) => [row, patch] as const)
  return A.getSomes(A.map(order, (row) => O.map(R.get(patches, row), (patch): Written => ({ row, patch }))))
}

/** Recorded as one group act: the group presses always; accept and leave out when they change several rows. */
const isGroupAct: {
  (rows: number): (action: Action) => boolean
  (action: Action, rows: number): boolean
} = dual(2, (action: Action, rows: number): boolean =>
  Action.match(action, {
    AcceptGroup: () => true,
    ChooseGroup: () => true,
    RevertGroup: () => true,
    Accept: () => rows > 1,
    LeaveOut: () => rows > 1,
    Keep: () => false,
    PutBack: () => false,
    Edit: () => false,
    Revert: () => false,
    Undo: () => false,
    Redo: () => false
  })
)

/** The written rows split by the exact patch each got. */
export const partsOf = (unit: Unit): ReadonlyArray<Part> =>
  A.reduce(unit, A.empty<Part>(), (parts, written) =>
    O.match(
      A.findFirstIndex(parts, (part) => Patch.equivalence(part.patch, written.patch)),
      {
        onNone: () => A.append(parts, Part.make({ patch: written.patch, rows: [written.row] })),
        onSome: (at) =>
          A.map(parts, (part, index) =>
            index === at ? Part.make(Struct.assign(part, { rows: A.append(part.rows, written.row) })) : part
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
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (): Effect.fn.Return<O.Option<never>, never> {
      return yield* Effect.succeedNone
    }
  )
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})
export const story = Story.make(Catalog, {
  layer: CatalogHandlers.pipe(
    Layer.provide(NobodyAsked),
    Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
    Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
    Layer.provide(suggestionPassMemory),
    Layer.provide(draftRowsMemory)
  )
})
type Step = Parameters<typeof story>[number]
export const dana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "mem_dana",
  name: "Mem_dana",
  role: "editor",
  agent: O.none()
})
export const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "mem_ana",
  name: "Mem_ana",
  role: "editor",
  agent: O.none()
})

/** Every decided row's decision as the text the model holds: the flags the contract's `RowDecision` is stored as. */
const Texts = S.Record(S.String, S.fromJsonString(RowDecision)).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const Flags = S.fromJsonString(RowDecision).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const textsOf = (decisions: SavedDecisions): Effect.Effect<R.ReadonlyRecord<string, string>> =>
  Effect.orDie(Texts.encodeEffect(decisions))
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
  }).pipe($I.annotate("ComparedRow", { description: "A complete comparison of one row's independent decision texts" }))
) {}
/** The region's decisions as the texts the server is sent. */
export const regionTexts = (decisions: R.ReadonlyRecord<string, ReviewDecision>) =>
  textsOf(toServerDecisions(decisions))

/**
 * What a model press sent to the server
 *
 * @see {@link Sent.Encoded} for the cases tagged `Nothing` and `RowAct` among others
 * @category models
 */
export const Sent = S.TaggedUnion({
  Nothing: {},
  RowAct: { row: S.String, change: S.Int },
  GroupAct: { step: S.String, change: S.Int }
}).pipe($I.annotate("Sent", { description: "What a model press sent to the server" }))
export type Sent = typeof Sent.Type
export declare namespace Sent {
  /**
   * The input representation of `Sent`.
   *
   * @see {@link Sent} for the schema that checks the cases tagged `Nothing` and `RowAct` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Nothing" }
    | { readonly _tag: "RowAct"; readonly row: string; readonly change: number }
    | { readonly _tag: "GroupAct"; readonly step: string; readonly change: number }
}

/** What an undo sent came to: taken, or refused with one of the two rejections a live screen can meet. */
const Undid = LiteralKit(["Taken", "GroupedAfter", "NotYourStep"])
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
  readonly rows: R.ReadonlyRecord<string, RowState.State>
  readonly groups: R.ReadonlyRecord<string, GroupState.State>
}

/**
 * What a screen says it has received when it sends a press: the import's last act on a group, how many changes the
 * import has, the change of each row's top decision, and the change each row's last undo took back.
 */
interface Seen {
  readonly lastGroup: number
  readonly changes: number
  readonly tops: R.ReadonlyRecord<string, number>
  readonly undone: R.ReadonlyRecord<string, number>
  /** Each row's own decisions and the groups, as that screen holds them: what it says of a row is read from these. */
  readonly own: R.ReadonlyRecord<string, ReadonlyArray<Held>>
  readonly groups: ReadonlyArray<KnownGroup>
}
/**
 * Where a press is sent from: a screen that has every change; one that has all but the other person's last act
 * ("BehindOne"); or one that has none of the other person's acts since its own presser's last change ("BehindAll").
 */
const Screen = LiteralKit(["Live", "BehindOne", "BehindAll"])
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
export const sealed = (levels: ReadonlyArray<Level>): string =>
  A.reduce(levels, "", (below, level) => seal({ level, below }))

/**
 * What an undo brings back under a row's history three or more decisions deep: its third-last level, and the levels
 * below that sealed. A shallower history brings back no level and nothing below. `what` names the history in the
 * assertion.
 */
const keptBelow = ({
  stack,
  what
}: {
  readonly stack: ReadonlyArray<Held>
  readonly what: string
}): { readonly next: Level; readonly below: string } => {
  if (stack.length < 3) return { next: noLevel, below: "" }
  const thirdLast = A.get(stack, stack.length - 3)
  assertTrue(O.isSome(thirdLast), `${what} has its third-last level`)
  return { next: thirdLast.value.level, below: sealed(A.map(A.take(stack, stack.length - 3), (held) => held.level)) }
}

/**
 * The model as a live screen holds it. Each command is written with the events the model must record for it, worked
 * out from what the screen received (a story fails on any other event and on a rejection), and after each press the
 * instances it touched are read back from the model itself: the fold reads those, never this bookkeeping.
 */
export const modelSide = (input: {
  readonly rows: number
  readonly rowIds: ReadonlyArray<string>
  readonly first: Actor
}) => {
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
  let own: R.ReadonlyRecord<string, ReadonlyArray<Held>> = R.fromIterableWith(input.rowIds, (row) => [
    row,
    A.empty<Held>()
  ])
  let groups: ReadonlyArray<KnownGroup> = []
  let touchedRows: ReadonlyArray<string> = []
  let touchedGroups: ReadonlyArray<string> = []
  let readRows: R.ReadonlyRecord<string, RowState.State> = R.empty<string, RowState.State>()
  let readGroups: R.ReadonlyRecord<string, GroupState.State> = R.empty<string, GroupState.State>()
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
  let behindAnswers: R.ReadonlyRecord<string, number> = {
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
  let undoneOf: R.ReadonlyRecord<string, LastUndo> = R.fromIterableWith(input.rowIds, (row) => [row, LastUndo.make({})])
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
        undone: R.fromIterableWith(input.rowIds, (row) => [row, undoneChange(row)]),
        own,
        groups
      }
    })
  }
  /**
   * What a screen that is behind says it saw: the bookkeeping as it was before the other person's last act
   * ("BehindOne"), or before the first of the other person's acts since the presser's own last change ("BehindAll").
   * Either holds only while the import's last change is the other person's: a screen is never behind its own act.
   */
  const staleFor: {
    (screen: Screen): (actor: Actor) => O.Option<Seen>
    (actor: Actor, screen: Screen): O.Option<Seen>
  } = dual(2, (actor: Actor, screen: Screen): O.Option<Seen> => {
    if (Screen.is.Live(screen)) return O.none()
    const since = A.takeWhile(A.reverse(history), (entry) => entry.by !== actor.memberId)
    return O.map(Screen.is.BehindOne(screen) ? A.head(since) : A.last(since), (entry) => entry.before)
  })
  const heldBack: {
    (answer: BehindAnswer): (command: string) => void
    (command: string, answer: BehindAnswer): void
  } = dual(2, (command: string, answer: BehindAnswer): void => {
    const key = `${command} ${answer}`
    const next = R.modify(behindAnswers, key, Num.increment)
    assertTrue(O.isSome(next), `the observed answer category is initialized: ${key}`)
    behindAnswers = next.value
  })
  const as = (actor: Actor): void => {
    if (actor.memberId === acting.memberId) return
    steps.push(Story.provide(CurrentActor, actor))
    acting = actor
  }
  /** The instances a screen holds: each row's top decision, and the groups. */
  const instancesOf = (held: {
    readonly own: R.ReadonlyRecord<string, ReadonlyArray<Held>>
    readonly groups: ReadonlyArray<KnownGroup>
  }): Instances => ({
    own: R.filterMap(
      held.own,
      Filter.fromPredicateOption((stack) =>
        O.map(A.last(stack), (top) => ({ change: top.level.change, decision: top.decision }))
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
    /** Whether the screen already shows the act on a row whose flags are `flagsNow`: as it reads where covered. */
    const readsAs = (flagsNow: string): boolean => (covered ? input.asItReads : flags === flagsNow)
    /** "No change" where the screen already shows what the act asks; otherwise nothing is said here. */
    const noChangeWhen = (same: boolean) => (same ? O.some(noChangeHere) : O.none())
    /** The answer to a screen that saw another decision on top than the one the row holds, `level`. */
    const decidedOver = (level: Level) =>
      !covered && flags === level.flags && level.change > lastGroup
        ? noChangeHere
        : seen.saw > level.change
          ? refused("PutBackSince", Story.rejected(PutBackSince.make({ by: level.by, change: level.change })))
          : refused("DecidedSince", Story.rejected(DecidedSince.make({ by: level.by, change: level.change })))
    const onRow = O.match(top, {
      onNone: () =>
        seen.saw === 0
          ? noChangeWhen(readsAs(NO_DECISION))
          : O.some(
              !covered && flags === NO_DECISION && lastGroup === 0
                ? noChangeHere
                : refused("NoLongerThere", Story.rejected(NoLongerThere.make({})))
            ),
      onSome: ({ level }) =>
        seen.saw === level.change ? noChangeWhen(readsAs(level.flags)) : O.some(decidedOver(level))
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
      const texts = yield* regionTexts(R.singleton(row, decision))
      const flags = texts[row]
      assertDefined(flags)
      const stack = stackOf(row)
      const top = A.last(stack)
      const saw = topOf(stack)
      const covered = coveredIn(known(), row)
      // On a covered row the screen says whether the press leaves it reading as it reads through its groups: then it is
      // no change, and recorded as nobody's.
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
    const named = O.filter(A.last(stack), (top) => top.level.change === undo)
    const mine = O.exists(named, (top) => top.level.by === actor.memberId)
    const notYours = () => NotYourStep.make({ otherAuthor: O.isSome(named) })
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
      const then = O.getOrElse(R.get(stale.own, row), A.empty)
      const mineThen = O.exists(A.last(then), (top) => top.level.change === undo && top.level.by === actor.memberId)
      if (!mineThen) return
      const staleUndo = R.get(stale.undone, row)
      assertTrue(O.isSome(staleUndo), "every staged row has an undo comparison in the stale screen")
      const sawUndone = staleUndo.value
      // The row holds the sender's decision now as that screen shows it, with an undo on the row between that the
      // screen has not received (another person decided over it and took that back): held, with whose undo it was.
      const undone = lastUndo(row)
      if (mine && sawUndone === undone.change) return
      const keptThen = keptBelow({ stack: then, what: "the stale kept history" })
      const why = mine
        ? {
            name: "UndoneSince" as const,
            rejected: Story.rejected(UndoneSince.make({ by: undone.by, change: undone.change }))
          }
        : { name: "NotYourStep" as const, rejected: Story.rejected(notYours()) }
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
            next: keptThen.next,
            below: keptThen.below
          })
        ),
        why.rejected,
        ...nothingNew
      )
      heldBack("UndoRowStep", why.name)
    })
    // Someone else decided the row since: it holds no decision of the sender's to take back.
    if (!mine) {
      steps.push(when(command), Story.rejected(notYours()), ...nothingNew)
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
    return "Taken"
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
      const patch = yield* GroupPatches.encodeEffect(A.map(parts, (part) => part.patch))
      const rows = yield* GroupRows.encodeEffect(A.map(parts, (part) => part.rows))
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
      groups = A.append(
        groups,
        Struct.assign(GroupUnit.make({ change, undoneAt: 0, parts }), {
          step,
          by: actor.memberId,
          under: topGroup,
          count
        })
      )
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
            const otherAuthor = group.undoneAt === 0
            steps.push(when(command), Story.rejected(NotYourStep.make({ otherAuthor })), ...nothingNew)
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
          return "Taken"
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
        Nothing: (): Undid => "Taken",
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
        deepest: R.reduce(own, 0, (most, stack) => Math.max(most, stack.length)),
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
export const decoded = Effect.fnUntraced(function* (reading: Reading): Effect.fn.Return<Instances, never> {
  const own = yield* Effect.forEach(
    R.toEntries(reading.rows),
    Effect.fnUntraced(function* ([row, state]): Effect.fn.Return<readonly [string, O.Option<Own>], never> {
      if (!RowState.guards.Decided(state)) return [row, O.none()] as const
      const decision = yield* Effect.orDie(Flags.decodeEffect(state.flags))
      const instance = O.map(R.get(toRegionDecisions(R.singleton(row, decision)), row), (region) => ({
        change: state.change,
        decision: region
      }))
      return [row, instance] as const
    }),
    { concurrency: 1 }
  )
  const groups = yield* Effect.forEach(
    R.values(reading.groups),
    Effect.fnUntraced(function* (state): Effect.fn.Return<O.Option<GroupUnit>, S.SchemaError> {
      if (!GroupState.guards.Decided(state)) return O.none<GroupUnit>()
      const patches = yield* GroupPatches.decodeEffect(state.patch)
      const rows = yield* GroupRows.decodeEffect(state.rows)
      const parts = A.zipWith(patches, rows, (patch, named): Part => Part.make({ patch, rows: named }))
      // The group's standing as the fold's unit says it: 0 in force, else the change that undid it.
      const undoneAt = yield* ActStandingFromUndoneAt.encodeEffect(state.standing)
      return O.some<GroupUnit>(GroupUnit.make({ change: state.change, undoneAt, parts }))
    }, Effect.orDie),
    { concurrency: 1 }
  )
  const instances: Instances = { own: R.getSomes(R.fromEntries(own)), groups: A.getSomes(groups) }
  return instances
})

/** The rows where the fold of the model's instances and the decisions `act` holds say different things. */
const apartFrom: {
  (expected: R.ReadonlyRecord<string, string>): (reading: Reading) => Effect.Effect<ReadonlyArray<string>>
  (reading: Reading, expected: R.ReadonlyRecord<string, string>): Effect.Effect<ReadonlyArray<string>>
} = dual(
  2,
  Effect.fnUntraced(function* (
    reading: Reading,
    expected: R.ReadonlyRecord<string, string>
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
type Touches = R.ReadonlyRecord<string, number>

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
 * How a press is translated and sent. `redo`: "Same" sends the undone unit's own rows and patches again; "Again"
 * presses the action again on the screen (counterexample C1). `rows`: "Changed" sends only the rows whose decision the
 * press changed; "Written" every row `act` wrote, a covered row's no-change press included (counterexample C2, which
 * the model now answers "no change", so both agree; the properties send "Written" for three presses in ten).
 * `screen`: "BehindOne" and "BehindAll" send the press first as a screen would that has not received the other
 * person's last act, or any of their acts since the presser's own last change.
 */
export interface How {
  readonly redo: "Same" | "Again"
  readonly rows: "Changed" | "Written"
  readonly screen: Screen
}
export const right: How = { redo: "Same", rows: "Changed", screen: "Live" }

type Recheck = Parameters<typeof act>[0]["recheck"]

/** What one press came to: what kind of press, what it sent, whether the reference had an answer, any refusal. */
interface Pressed {
  readonly kind: "New" | "Undo" | "Redo"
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
export const liveReview = (input: {
  readonly side: ModelSide
  readonly rows: (decisions: R.ReadonlyRecord<string, ReviewDecision>) => ReadonlyArray<ReviewRow>
  readonly recheck: Recheck
  /** Which steps count as naming a row: any whose rows hold it (the default), or only one that changed it. */
  readonly touching: "Named" | "Changed"
}) => {
  let decisions = HashMap.empty<string, ReviewDecision>()
  let people: R.ReadonlyRecord<string, Person> = { [dana.memberId]: nobody, [ana.memberId]: nobody }
  let touch: Touches = R.fromIterableWith(input.rows({}), (row) => [row.id, 0])
  let tick = 0
  let presses = 0
  const expected: Array<O.Option<R.ReadonlyRecord<string, string>>> = []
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
   * Each row of a step gets a new touch (with `touching: "Changed"`, only a row whose decision it changed from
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
      const prior: Touches = R.fromIterableWith(rows, (row) => [row, touchOf(row)] as const)
      for (const row of rows) {
        const unchanged = decisions.pipe(
          HashMap.get(row),
          O.match({
            onNone: () =>
              !before.pipe(
                HashMap.get(row),
                O.exists((decision) => !ReviewDecision.isEmpty(decision))
              ),
            onSome: (now) => before.pipe(HashMap.get(row), holdsAlready(now))
          })
        )
        if (input.touching === "Changed" && unchanged) continue
        tick += 1
        touch = R.set(touch, row, tick)
      }
      const after: Touches = R.fromIterableWith(rows, (row) => [row, touchOf(row)] as const)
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
      const moved = decisions.pipe(
        HashMap.get(row),
        O.match({
          onNone: () => !before.pipe(HashMap.get(row), holdsAlready(undecided)),
          onSome: (now) => !before.pipe(HashMap.get(row), holdsAlready(now))
        })
      )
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
      return A.contains(also, row) || O.isNone(now) || !before.pipe(HashMap.get(row), holdsAlready(now.value))
    })
    return {
      label: "as the model has it",
      notice: O.none(),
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
      const after = (written: Written) => decisions.pipe(HashMap.get(written.row), applyPatch(written.patch))
      const sending =
        how.rows === "Written"
          ? unit
          : A.filter(unit, (written) => !decisions.pipe(HashMap.get(written.row), holdsAlready(after(written))))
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
      const ours = decisions.pipe(HashMap.get(w.row), applyPatch(w.patch))
      next.decisions.pipe(
        HashMap.get(w.row),
        O.match({
          onNone: () => apart.push(`${step} ${w.row}: the patch is not act's`),
          onSome: (acts) => {
            if (!sameDecision(ours, acts)) apart.push(`${step} ${w.row}: the patch is not act's`)
          }
        })
      )
    }
  })

  interface PressOptions {
    readonly shown: ReturnType<typeof look>
    readonly action: Action
    readonly how: How
  }

  const press: {
    (options: PressOptions): (actor: Actor) => Effect.Effect<Pressed>
    (actor: Actor, options: PressOptions): Effect.Effect<Pressed>
  } = dual(
    2,
    Effect.fnUntraced(function* (actor: Actor, { action, how, shown }: PressOptions): Effect.fn.Return<Pressed, never> {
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
      let pressed: Pressed = { kind: "New", sent: Sent.cases.Nothing.make({}), answer: true, undid: "Taken", rows: [] }
      if (action.type === "Undo") {
        O.map(O.all([A.last(person.undo), A.last(person.steps.undo)]), ([done, taken]) => {
          const answer = stands(rowsOf(taken), O.some(done.after))
          const undid = input.side.undo(actor, step, done.sent, how.screen)
          pressed = { kind: "Undo", sent: done.sent, answer, undid, rows: A.map(done.unit, (w) => w.row) }
          if (Undid.is.NotYourStep(undid)) {
            people = R.set(people, actor.memberId, {
              ...person,
              undo: A.dropRight(person.undo, 1),
              steps: { ...person.steps, undo: A.dropRight(person.steps.undo, 1) }
            })
          }
          if (Undid.is.Taken(undid)) {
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
      } else if (action.type === "Redo") {
        yield* O.match(O.all([A.last(person.redo), A.last(person.steps.redo)]), {
          onNone: () => Effect.void,
          onSome: Effect.fnUntraced(function* ([back, mirror]): Effect.fn.Return<void, never> {
            const answer = stands(rowsOf(mirror), back.expect)
            const out = actOn({ undo: [], redo: [mirror] }, action)
            // A redo is a new act. "Same": the undone unit's own rows and patches, on the decisions as they are now.
            const unit =
              how.redo === "Same" ? back.unit : patchesFor({ views: shown.views, decisions, action: back.action })
            const sent = yield* send(unit, { actor, step, action: back.action, how })
            pressed = { kind: "Redo", sent, answer, undid: "Taken", rows: A.map(unit, (w) => w.row) }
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
        pressed = { kind: "New", sent, answer: true, undid: "Taken", rows: A.map(unit, (w) => w.row) }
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
      expected.push(pressed.answer && pressed.undid === "Taken" ? O.some(held) : O.none())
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
export const verdict: {
  (
    expected: ReadonlyArray<O.Option<R.ReadonlyRecord<string, string>>>
  ): (side: ModelSide) => Effect.Effect<ReadonlyArray<string>, StoryFailure>
  (
    side: ModelSide,
    expected: ReadonlyArray<O.Option<R.ReadonlyRecord<string, string>>>
  ): Effect.Effect<ReadonlyArray<string>, StoryFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (
    side: ModelSide,
    expected: ReadonlyArray<O.Option<R.ReadonlyRecord<string, string>>>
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
export const screenReads = Effect.fnUntraced(function* (input: {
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
  const pickedCheckpoint = input.pick % (pressed.length + 1)
  const checkpoint = Number.isInteger(pickedCheckpoint) && pickedCheckpoint > 0 ? pickedCheckpoint : 0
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
  const initialSnapshot = yield* read([])
  const replay = yield* Effect.forEach(
    pressed,
    Effect.fnUntraced(function* (press, index): Effect.fn.Return<{
      readonly apart: ReadonlyArray<string>
      readonly saved: O.Option<{ readonly snapshot: ReviewSnapshot; readonly cursor: number }>
    }> {
      const current = yield* read(press)
      const expected = readings[index]
      assertDefined(expected)
      expect(current.place.change).toBe(expected.change)
      const texts = yield* textsOf(R.fromIterableWith(current.decisions, (row) => [row.row, row.decision] as const))
      const differs = yield* apartFrom(expected, texts)
      const apart = A.map(differs, (row) => `press ${index}, ImportReview at change ${current.place.change}: ${row}`)
      if (index + 1 !== checkpoint) return { apart, saved: O.none() }
      const before = yield* entriesAfter(0)
      const cursor = O.match(A.last(before), { onNone: () => 0, onSome: ({ envelope }) => envelope.seq })
      return { apart, saved: O.some({ snapshot: current, cursor }) }
    }),
    { concurrency: 1 }
  )
  const saved =
    checkpoint === 0
      ? O.some({ snapshot: initialSnapshot, cursor: 0 })
      : O.flatMap(A.get(replay, checkpoint - 1), ({ saved }) => saved)
  const { snapshot, cursor } = yield* Effect.fromOption(saved).pipe(Effect.orDie)
  const apart = A.flatMap(replay, ({ apart }) => apart)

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
    groups: R.fromIterableWith(
      snapshot.groups,
      ({ step, change, parts }) => [step, GroupUnit.make({ change, parts, undoneAt: 0 })] as const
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
                Effect.map(FlagsText.decodeEffect(flags), (decision) => ({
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
            const patches = yield* GroupPatches.decodeEffect(patch)
            const named = yield* GroupRows.decodeEffect(rows)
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
export const flagsOf = (decisions: R.ReadonlyRecord<string, ReviewDecision>) => R.map(decisions, (d) => toFlags(d))

// ---------------------------------------------------------------------------------------------------------------
// 2 and 3. One person on a live screen, on the messy sample
// ---------------------------------------------------------------------------------------------------------------

/** The rows the Review step gives the region for decisions, and its recheck: the app's own wiring. */
const messy = (table: StagedTable) => {
  const input = { ...noHistory, table, choices: [], storedItems: [] }
  const check = recheckRow({ ...input, formatters: englishReviewFormatters })
  const recheck = (asked: { readonly row: ReviewRow; readonly cells: R.ReadonlyRecord<string, string> }) => {
    const checked = check({ id: asked.row.id, values: asked.cells })
    const answered = asked.cells[storedChoice] === "Keep" || asked.cells[storedChoice] === "Replace"
    if (O.exists(checked, ({ problem }) => problem.kind === "Changed") && answered)
      return ReviewRow.problemOf(asked.row)
    return O.map(checked, ({ problem, rivalGroups }) =>
      toRegionProblem(problem, { withoutRivals: false, groups: regionRivalGroups(rivalGroups), stored: [] })
    )
  }
  const rows = (decisions: R.ReadonlyRecord<string, ReviewDecision>) => {
    const server = toServerDecisions(decisions)
    return toRegionRows(review({ formatters: englishReviewFormatters, ...input, decisions: server }), server)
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
    const column = O.flatMap(RowView.openProblem(view), (problem) => Problem.columnOf(problem))
    return [
      ...(view.status === "Needs" || view.status === "Ready" ? [{ type: "LeaveOut" as const, rowIds: [id] }] : []),
      ...(view.status === "Out" ? [{ type: "PutBack" as const, rowId: id }] : []),
      ...RowView.openProblem(view).pipe(
        O.flatMap((problem) => Problem.fixOf(problem)),
        O.match({
          onNone: A.empty,
          onSome: () => (view.status === "Needs" ? [{ type: "Accept" as const, rowIds: [id] }] : [])
        })
      ),
      ...RowView.openProblem(view).pipe(
        O.flatMap((problem) => problem.rivals),
        O.match({ onNone: A.empty, onSome: () => [{ type: "Keep" as const, rowId: id }] })
      ),
      ...O.match(column, {
        onNone: A.empty,
        onSome: (column) =>
          view.status === "Needs"
            ? RowView.openProblem(view).pipe(
                O.flatMap((problem) => Problem.choicesOf(problem)),
                O.toArray,
                A.flatten,
                A.map((choice) => choice.value),
                A.append("ZZZ-9999"),
                A.map((value) => ({ type: "Edit" as const, rowId: id, column, value }))
              )
            : []
      }),
      ...A.map(R.keys(view.marks), (marked) => ({
        type: "Revert" as const,
        rowId: id,
        column: marked,
        how: "Undo" as const
      }))
    ]
  })

/**
 * The actions a person could press now on several rows: three busy rows left out or their fixes accepted at once,
 * each waiting group's accept and choice (all of it, or with its first row unticked), each applied group's undo.
 */
const groupPresses = (views: ReadonlyArray<RowView>): ReadonlyArray<Action> => {
  const busy = A.take(views, BUSY_ROWS)
  const open = A.filter(busy, (view) => view.status === "Needs" || view.status === "Ready")
  const fixable = A.filter(
    busy,
    (view) =>
      view.status === "Needs" &&
      RowView.openProblem(view).pipe(
        O.flatMap((problem) => Problem.fixOf(problem)),
        O.isSome
      )
  )
  return [
    ...(open.length > 1 ? [{ type: "LeaveOut" as const, rowIds: A.map(A.take(open, 3), (view) => view.row.id) }] : []),
    ...(fixable.length > 1
      ? [{ type: "Accept" as const, rowIds: A.map(A.take(fixable, 3), (view) => view.row.id) }]
      : []),
    ...A.flatMap(waitingGroups({ kind: O.none(), views }), (group): ReadonlyArray<Action> => [
      { type: "AcceptGroup", groupId: group.id, except: [] },
      { type: "AcceptGroup", groupId: group.id, except: A.take(group.rowIds, 1) },
      { type: "ChooseGroup", groupId: group.id, value: group.to, except: [] },
      { type: "ChooseGroup", groupId: group.id, value: "ZZZ-9999", except: [] }
    ]),
    ...A.map(appliedGroups(views), (group) => ({ type: "RevertGroup" as const, groupId: group.id }))
  ]
}

/** An undo for turns under 30 while there is a step to undo, a redo for turns under 40 while there is one to put back. */
const historyPress = ({
  turn,
  history
}: {
  readonly turn: number
  readonly history: Person["steps"]
}): O.Option<Action> =>
  turn < 30 && A.isReadonlyArrayNonEmpty(history.undo)
    ? O.some({ type: "Undo" as const })
    : turn < 40 && A.isReadonlyArrayNonEmpty(history.redo)
      ? O.some({ type: "Redo" as const })
      : O.none()

/**
 * The presses the screen offers for a turn: on one row (the followed rows first) for turns under 80, on several rows
 * otherwise, or the other kind when the screen offers none of the first.
 */
const screenPresses = ({
  turn,
  views,
  focus
}: {
  readonly turn: number
  readonly views: ReadonlyArray<RowView>
  readonly focus: ReadonlyArray<string>
}): ReadonlyArray<Action> => {
  const onFocus = rowPresses(A.filter(views, (view) => A.contains(focus, view.row.id)))
  const one = A.isReadonlyArrayNonEmpty(onFocus) ? onFocus : rowPresses(views)
  const several = groupPresses(views)
  const [first, other] = turn < 80 ? [one, several] : [several, one]
  return A.isReadonlyArrayNonEmpty(first) ? first : other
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
    return O.orElse(historyPress({ turn, history }), () => {
      const actions = screenPresses({ turn, views, focus })
      return A.get(actions, Math.floor(pick / 100) % Math.max(actions.length, 1))
    })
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
  (people: "One" | "Two"): (pick: number) => How
  (pick: number, people: "One" | "Two"): How
} = dual(2, (pick: number, people: "One" | "Two"): How => ({
  redo: "Same",
  rows: Math.floor(pick / 1000) % 10 < 3 ? "Written" : "Changed",
  screen:
    people === "One" || Math.floor(pick / 10_000) % 10 >= 4
      ? Screen.Enum.Live
      : Math.floor(pick / 10_000) % 10 < 2
        ? Screen.Enum.BehindOne
        : Screen.Enum.BehindAll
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
export const walkStart: { readonly people: "One" | "Two"; readonly touching: "Named" | "Changed" } = {
  people: "One",
  touching: "Named"
}

interface WalkOptions {
  readonly picks: ReadonlyArray<number>
  readonly checkpoint?: number
  readonly people: "One" | "Two"
  readonly touching: "Named" | "Changed"
}

export const walk: {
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
    // With two people, some presses target a row the other person's last press named.
    const first: { readonly by: string; readonly rows: ReadonlyArray<string> } = { by: "", rows: [] }
    type Refusal = { readonly text: string; readonly previous: O.Option<Refusal> }
    const startTally = {
      last: first,
      refusals: O.none<Refusal>(),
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
      stacked: A.empty<string>(),
      noAnswer: 0,
      groupedAfter: 0,
      notYourStep: 0
    }
    type WalkTally = typeof startTally
    const countTaken: {
      (result: Pressed): (tally: WalkTally) => WalkTally
      (tally: WalkTally, result: Pressed): WalkTally
    } = dual(2, (tally: WalkTally, { kind, sent, answer }: Pressed): WalkTally => {
      const increments = (applies: boolean) =>
        applies
          ? { acts: Number(kind !== "Undo"), undos: Number(kind === "Undo"), redos: Number(kind === "Redo") }
          : { acts: 0, undos: 0, redos: 0 }
      const isGroup = Sent.guards.GroupAct(sent)
      const group = increments(isGroup)
      const row = increments(Sent.guards.RowAct(sent))
      const split = isGroup && kind !== "Undo" && side.partsIn(sent.step) > 1
      const depth = side.depth()
      return {
        ...tally,
        noAnswer: tally.noAnswer + Number(!answer),
        groupActs: tally.groupActs + group.acts,
        groupUndos: tally.groupUndos + group.undos,
        rowActs: tally.rowActs + row.acts,
        rowUndos: tally.rowUndos + row.undos,
        redos: tally.redos + Number(kind === "Redo"),
        groupRedos: tally.groupRedos + group.redos,
        rowRedos: tally.rowRedos + row.redos,
        splitGroups: tally.splitGroups + Number(split),
        mostInForce: Math.max(tally.mostInForce, depth.inForce),
        deepest: Math.max(tally.deepest, depth.deepest),
        stacked: A.union(tally.stacked, depth.stacked)
      }
    })
    const countPress: {
      (actorId: string, result: Pressed): (tally: WalkTally) => WalkTally
      (tally: WalkTally, actorId: string, result: Pressed): WalkTally
    } = dual(3, (tally: WalkTally, actorId: string, result: Pressed): WalkTally => {
      const { rows, kind, answer, undid } = result
      const counted = {
        ...tally,
        last: A.isReadonlyArrayNonEmpty(rows) ? { by: actorId, rows } : tally.last,
        refusals:
          people === "One" && (!answer || undid !== "Taken")
            ? O.some({ text: `${kind}: answer ${answer}, ${undid}`, previous: tally.refusals })
            : tally.refusals,
        groupedAfter: tally.groupedAfter + Number(Undid.is.GroupedAfter(undid)),
        notYourStep: tally.notYourStep + Number(Undid.is.NotYourStep(undid))
      }
      return undid === "Taken" ? countTaken(counted, result) : counted
    })
    const {
      last: _last,
      refusals,
      stacked,
      noAnswer,
      groupedAfter,
      notYourStep,
      ...tally
    } = yield* Effect.reduce(
      picks,
      () => startTally,
      Effect.fnUntraced(function* (tally, pick): Effect.fn.Return<typeof startTally> {
        const actor = people === "Two" && pick >= 500_000 ? ana : dana
        const following = people === "Two" && tally.last.by !== actor.memberId && Math.floor(pick / 100_000) % 5 < 2
        const shown = live.look()
        const press = pressFor(pick, live.history(actor), shown.views, following ? tally.last.rows : [])
        return yield* O.match(press, {
          onNone: () => Effect.succeed(tally),
          onSome: (action) =>
            Effect.map(live.press(actor, { shown, action, how: howFor(pick, people) }), (result) =>
              countPress(tally, actor.memberId, result)
            )
        })
      })
    )
    const refused = A.reverse(
      Iterable.unfold(
        refusals,
        O.map(({ text, previous }) => [text, previous])
      )
    )
    const folded = yield* verdict(side, live.expected)
    const screened = yield* O.match(O.fromUndefinedOr(checkpoint), {
      onNone: () => Effect.succeed(A.empty<string>()),
      onSome: (pick) => Effect.scoped(screenReads({ side, table, pick }))
    })
    const apart = [...live.apart, ...side.odd, ...refused, ...folded, ...screened]
    const compared = A.filter(live.expected, O.isSome).length
    const walked: Walked = {
      apart,
      ...tally,
      stackedRows: stacked.length,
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
 * ninety. The run uses the first entries up to the count chosen by {@link Presses}.
 *
 * @see {@link Picks.Encoded} for the 90 numbers from which a run chooses its presses
 * @category models
 */
export const Picks = S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 999_999 }))).check(
  S.isMinLength(90),
  S.isMaxLength(90)
)
export type Picks = typeof Picks.Type
export declare namespace Picks {
  /**
   * The input representation of `Picks`.
   *
   * @see {@link Picks} for the schema that checks the 90 numbers from which a run chooses its presses
   * @category models
   */
  export type Encoded = ReadonlyArray<number>
}
/**
 * How many of the 90 entries in {@link Picks} the run uses
 *
 * @see {@link Presses.Encoded} for the number of presses from 60 through 90
 * @category models
 */
export const Presses = S.Int.check(S.isBetween({ minimum: 60, maximum: 90 }))
export type Presses = typeof Presses.Type
export declare namespace Presses {
  /**
   * The input representation of `Presses`.
   *
   * @see {@link Presses} for the schema that checks the number of presses from 60 through 90
   * @category models
   */
  export type Encoded = number
}
export const SEED = 20261122
export const RUNS = 25

/** What the runs of one property did, added up: the most in force and the deepest are the most any run reached. */
type Tally = Omit<Walked, "apart">
export const nothingYet: Tally = {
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
/**
 * The expected tallies for 25 seeded two-person runs. Both properties compare their own results against these
 * counts, allowing them to run independently. The changed-row property asserts its own `compared` and `noAnswer`.
 */
export const twoPeopleTally: Tally = {
  groupActs: 461,
  groupUndos: 144,
  rowActs: 561,
  rowUndos: 327,
  mostInForce: 23,
  deepest: 8,
  redos: 121,
  groupRedos: 18,
  rowRedos: 95,
  splitGroups: 26,
  stackedRows: 100,
  behindRowActs: 6,
  sealedUndos: 13,
  compared: 1578,
  noAnswer: 21,
  groupedAfter: 189,
  notYourStep: 20,
  rowGroupedAfter: 7,
  noChange: 6,
  noChangeCovered: 1,
  behindGroupedSince: 65,
  behindDecidedSince: 15,
  behindPutBackSince: 1,
  behindNoLongerThere: 6,
  behindNoChange: 2,
  behindUndoGroupedSince: 58,
  behindUndoNotYourStep: 7,
  behindUndoUndoneSince: 0,
  behindCoveredOtherwise: 15,
  behindReviewMovedOn: 27,
  behindUndoneSince: 2,
  behindGroupUndos: 26
}

export const addUp: {
  (walked: Walked): (tally: Tally) => Tally
  (tally: Tally, walked: Walked): Tally
} = dual(2, (tally: Tally, walked: Walked): Tally =>
  R.map(tally, (n, key) => (key === "mostInForce" || key === "deepest" ? Math.max(n, walked[key]) : n + walked[key]))
)
