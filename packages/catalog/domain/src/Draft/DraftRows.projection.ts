/**
 * Each act of an import's review written where its rows are stored: every row's decision as it reads now, the history
 * of every act on a row, what each match took back, and the import's start, Activity and place. The handler
 * gets one import's inputs at a time and writes them in one batch. Delivery is at
 * least once, so every write carries its event's place and the store writes each place once (decision 18).
 *
 * **Details**
 *
 * An act on a group is two events on two streams, the import's `GroupCounted` and the group's `GroupDecided`, and the
 * library orders a key's inputs only as they arrive, so either may come first, and other changes of the import between
 * them. So nothing here is written in the order it came: every input adds facts, each keyed by what it is of, and the
 * rows are read again from all of them each time. A row a group names is written when the group's rows arrive, from
 * every fact the store holds by then, and an undo of a group that has not arrived is kept until it does. The place is
 * what waits: it passes an act on a group only once both its events are in, and a match is read for what it took back
 * when the place passes it, from the facts made before it, so neither depends on which event came first.
 *
 * What a match took back is read by `outOfForce` (catalog-08), never by a second review: the rows read through it, and
 * the parts it names are its own. Once its place passes a match, its "MatchedAColumn" Activity line is written, in the legacy
 * batch's words, with the name the match recorded at the press and what it took back counted; the line is keyed by the
 * match, so a store handed it twice writes it once. A projection never sends a command, so running it again over the history (a new
 * `version`) acts on nothing but the store.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"
import type * as DomainStream from "@alchemy.run/domain/Stream"

import type { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { Group } from "../Group/Group.aggregate.ts"
import * as GroupDecided from "../Group/events/GroupDecided.event.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { outOfForce, outOfForceWithoutFile } from "../Import/Rematch.rules.ts"
import * as ActCounted from "../Import/events/ActCounted.event.ts"
import * as ColumnMatched from "../Import/events/ColumnMatched.event.ts"
import * as GroupCounted from "../Import/events/GroupCounted.event.ts"
import * as ImportConfirmed from "../Import/events/ImportConfirmed.event.ts"
import * as ImportRemoved from "../Import/events/ImportRemoved.event.ts"
import * as ImportReopened from "../Import/events/ImportReopened.event.ts"
import * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import type { ColumnsAt } from "../Import/values/ColumnsAt.value.ts"
import { MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import type { GroupMade, OwnMade } from "../Import/values/DecisionsMade.value.ts"
import { DecisionsMade } from "../Import/values/DecisionsMade.value.ts"
import { ColumnsText } from "../Import/values/FieldColumns.value.ts"
import type { OutOfForce } from "../Import/values/OutOfForce.value.ts"
import { TakenBack } from "../Import/values/TakenBack.value.ts"
import { itemsOfRow } from "../Review/Review.rules.ts"
import { ActionNoticeText } from "../Review/values/ActionNotice.value.ts"
import { GroupPatches } from "../Review/values/GroupPatches.value.ts"
import { GroupRows } from "../Review/values/GroupRows.value.ts"
import { Part } from "../Review/values/Part.value.ts"
import { uploadedLine } from "../Staging/UploadActivity.rules.ts"
import { $I } from "../internal/identity.ts"
import { memberNow } from "../internal/memberNow.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { RowKey } from "../values/RowKey.id.ts"
import { decisionHistoryOf } from "./DecisionHistory.rules.ts"
import { needsAtStartOf } from "./DraftReview.rules.ts"
import type { ComparedForReview } from "./DraftStore.port.ts"
import { DraftStore, noFile } from "./DraftStore.port.ts"
import { matchedLine, matchedLineId, removedLine, reopenedLine } from "./ImportActivity.rules.ts"
import { ImportActs } from "./ImportActs.stream.ts"
import { formerMember } from "./ImportBatches.rules.ts"
import { DecisionRow } from "./values/DecisionRow.value.ts"
import { DraftActivity } from "./values/DraftActivity.value.ts"
import { DraftFact, changeOf } from "./values/DraftFact.value.ts"
import { DraftMatchActivity } from "./values/DraftMatchActivity.value.ts"
import { DraftPlace } from "./values/DraftPlace.value.ts"
import type { DraftStanding } from "./values/DraftStanding.value.ts"
import { DraftStart } from "./values/DraftStart.value.ts"
import { DraftUploadActivity } from "./values/DraftUploadActivity.value.ts"
import type { DraftWriteKind } from "./values/DraftWrite.value.ts"
import { ActedWrite, DraftWrite, RemovedWrite, ReopenedWrite, StagedWrite } from "./values/DraftWrite.value.ts"
import { HistoryRow } from "./values/HistoryRow.value.ts"
import { InputPlace } from "./values/InputPlace.value.ts"

/**
 * The draft's start, upload Activity and place, its row decisions and history, and what its matches took back
 *
 * **Details**
 *
 * Every row's decision of an import, its history and what its matches took back, from the import's events and the
 * group acts' rows, one import at a time.
 *
 * @category models
 */
export class DraftRows extends Domain.Projection(
  "DraftRows",
  {
    from: [Import, Group],
    key: Import,
    // The group's rows go to the import they belong to. The import's own events need no route: they are its key.
    keyOf: { GroupDecided: ({ event }) => Import.ref(event.importId) },
    on: [
      ImportStaged.Event,
      ColumnMatched.Event,
      ActCounted.Event,
      GroupCounted.Event,
      GroupDecided.Event,
      ImportConfirmed.Event,
      ImportTakenBack.Event,
      ImportReopened.Event,
      ImportRemoved.Event
    ],
    writes: [ImportActs]
  },
  $I.named("DraftRows", {
    description:
      "The draft's start, upload Activity and place, its row decisions and history, and what its matches took back"
  })
) {}

const DraftRowsEvent = S.Union(DraftRows.definition.on).pipe(S.toTaggedUnion("_tag"))
const eventGuards = DraftRowsEvent.guards

/**
 * One input of `DraftRows`: an import's event or a group's rows, the import it is of, and its place.
 *
 * @category models
 */
export type DraftRowsInput = Projection.InputOf<typeof DraftRows>

/**
 * The most inputs of one import read against its facts, and written, at once. Reading an import costs as much as it
 * holds, and one write is one D1 batch of some seven statements an input: enough inputs that a long backlog does not
 * read the import once each, few enough that a run the host cuts off loses little.
 */
const inputsAtOnce = 50

/** Where an input's event is in its stream: what its write is marked by. */
const placeOfInput = (input: DraftRowsInput): InputPlace =>
  InputPlace.make({ stream: input.envelope.stream, seq: input.envelope.seq })

/** A row's own decision as the facts hold it, and whose it is. */
type OwnKnown = { readonly made: OwnMade; readonly by: string }
/** An act on a group as the facts hold it: what the reader is given, with its step and whose it is. */
type GroupKnown = GroupMade & { readonly step: string; readonly by: string }
/** The facts of one import, read: the columns at each matching, each row's own decision, every act on a group. */
type Known = {
  readonly columnsAt: ColumnsAt
  readonly own: R.ReadonlyRecord<string, OwnKnown>
  readonly groups: ReadonlyArray<GroupKnown>
}

const matchedOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Matched)
const ownOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Own)
const groupOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Group)
const undoneOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Undone)
const countedOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Counted)
const stoodOf = (facts: ReadonlyArray<DraftFact>) => A.filter(facts, DraftFact.guards.Stood)

const byMatching = Order.mapInput(Order.Number, (fact: DraftFact.Matched) => fact.matching)
const byChange = Order.mapInput(Order.Number, (group: GroupKnown) => group.change)
const byAct = Order.mapInput(Order.Number, (fact: DraftFact.Own) => fact.act)

/** One fact of each key: a row's latest act, a group's one record, a matching's one set of columns. */
const latestOwn = (facts: ReadonlyArray<DraftFact>): R.ReadonlyRecord<string, DraftFact.Own> =>
  R.map(
    A.groupBy(ownOf(facts), (fact) => fact.row),
    (own) => A.reduce(own, A.headNonEmpty(own), (latest, fact) => (latest.act >= fact.act ? latest : fact))
  )

/** The facts that have arrived through an import change, inclusive. */
const factsThrough: {
  (change: number): (facts: ReadonlyArray<DraftFact>) => ReadonlyArray<DraftFact>
  (facts: ReadonlyArray<DraftFact>, change: number): ReadonlyArray<DraftFact>
} = dual(2, (facts: ReadonlyArray<DraftFact>, change: number) => A.filter(facts, (fact) => changeOf(fact) <= change))

/** A value read, or left out. */
const kept = <A>(read: O.Option<A>): Result.Result<A, void> =>
  O.match(read, { onNone: () => Result.failVoid, onSome: Result.succeed })

/**
 * The facts of one import, read: each text by its one schema. A fact whose text does not read is left out of the
 * reading and stays among the facts as it came, so a handed-again batch reads it the same way and never stops on it.
 */
const knownOf = (facts: ReadonlyArray<DraftFact>): Known => {
  const matched = A.sort(
    A.dedupeWith(matchedOf(facts), (a, b) => a.matching === b.matching),
    byMatching
  )
  const columnsAt = A.filterMap(matched, (fact) =>
    ColumnsText.decodeOption(fact.columns).pipe(
      O.map((columns) => MatchingColumns.make({ matching: fact.matching, change: fact.change, columns })),
      kept
    )
  )
  // A row that holds no decision after its last act has nothing of its own.
  const own = A.filterMap(R.values(latestOwn(facts)), (fact) => {
    const holds: O.Option<number> = fact.holds
    return holds.pipe(
      O.flatMap((change) =>
        O.map(
          FlagsText.decodeOption(fact.flags),
          (decision) => [fact.row, { made: { change, madeOn: fact.madeOn, decision }, by: fact.by }] as const
        )
      ),
      kept
    )
  })
  const undone = undoneOf(facts)
  const groups = A.filterMap(
    A.dedupeWith(groupOf(facts), (a, b) => a.step === b.step),
    (fact) =>
      GroupPatches.decodeOption(fact.patch).pipe(
        O.zipWith(GroupRows.decodeOption(fact.rows), (patches, rows): GroupKnown => ({
          step: fact.step,
          by: fact.by,
          change: fact.change,
          madeOn: fact.madeOn,
          // 0 while it is in force, as the group's own state holds it.
          undoneAt: A.reduce(
            A.filter(undone, (one) => one.step === fact.step),
            0,
            (latest, one) => Math.max(latest, one.change)
          ),
          parts: A.zipWith(patches, rows, (patch, named) => Part.make({ patch, rows: named }))
        })),
        kept
      )
  )
  return { columnsAt, own: R.fromEntries(own), groups }
}

/** Read the last undone decision on every row at the same place as the other inputs. */
const ownUndone = (facts: ReadonlyArray<DraftFact>): R.ReadonlyRecord<string, number> => {
  const [, changes] = A.mapAccum(
    A.sort(ownOf(facts), byAct),
    HashMap.empty<string, DraftFact.Own>(),
    (previous, fact) => {
      const before = HashMap.get(previous, fact.row)
      if (O.exists(before, (one) => one.act === fact.act)) return [previous, O.none()]
      // A decision holds its own change. An undo holds the earlier decision, or none.
      const isUndo = O.match(fact.holds, { onNone: () => true, onSome: (held) => held < fact.act })
      const change = isUndo
        ? before.pipe(
            O.flatMap((one) => one.holds),
            O.map((held) => [fact.row, held] as const)
          )
        : O.none()
      return [HashMap.set(previous, fact.row, fact), change]
    }
  )
  return R.fromEntries(A.getSomes(changes))
}

/**
 * The inputs to the review fold at the place a reader will resume the stream from.
 *
 * **Example** (Omitting a later matcher from the earlier review)
 *
 * ```ts
 * import * as Context from "effect/Context"
 * import * as Effect from "effect/Effect"
 * import * as HashMap from "effect/HashMap"
 * import * as Layer from "effect/Layer"
 * import * as O from "effect/Option"
 * import * as Ref from "effect/Ref"
 *
 * import * as InMemory from "@alchemy.run/domain/InMemory"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
 * import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
 * import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
 * import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
 * import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
 * import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
 * import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
 * import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
 * import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 * import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
 * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
 * import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { Member } from "@inventory/kernel/Member"
 * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
 *
 * const memory = InMemory.make({ manual: true })
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
 * const sessions = Layer.succeed(SessionLookup, SessionLookup.of({
 *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() =>
 *     Effect.die(Invariant.make({ message: "The session is supplied by the caller" }))
 *   ),
 *   memberNow: Effect.fn("SessionLookup.memberNow")(({ id, organizationId }) =>
 *     Effect.succeedSome(Member.make({ id, organizationId, organizationName: "Workshop", name: "Ana", role: "editor" }))
 *   ),
 *   operatorOf: noOperator
 * }))
 * const program = Effect.gen(function* () {
 *   const drafts = yield* Layer.build(draftRowsMemory)
 *   const model = yield* Layer.build(Catalog.layer(CatalogHandlers).pipe(
 *     Layer.provide(Layer.succeedContext(drafts)),
 *     Layer.provide(suggestionPassTwins),
 *     Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
 *     Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
 *     Layer.provide(sessions),
 *     Layer.provide(memory.layer)
 *   ))
 *   const imports = Context.get(model, Import)
 *   const staged = ImportStaged.Event.make({
 *     organizationId: "org-1", fileName: "bolts.csv", rows: 1, columns: "{}", by: "ana"
 *   })
 *   yield* imports.import(Import.ref(importId), [staged], { commandId: "record-staging" })
 *   yield* memory.control.drain
 *
 *   const later = DraftFact.cases.Matched.make({
 *     matching: 1, change: 3, columns: "{}", by: O.some("ana"), byName: O.some("Ana")
 *   })
 *   yield* Ref.update(Context.get(drafts, DraftRowsMemory).ref, (state) => ({
 *     ...state, facts: HashMap.set(state.facts, importId, [later])
 *   }))
 *   const session = Layer.succeed(Session, (effect) => Effect.provideService(effect, CurrentActor, actor))
 *   const clients = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(
 *     Layer.provide(Layer.merge(session, Layer.succeedContext(model)))
 *   ))
 *   const member = Context.get(clients, CatalogMemberApi.Client)
 *   return yield* member.ImportReview({ importId })
 * })
 * const after = await program.pipe(Effect.scoped, Effect.runPromise)
 *
 * after.place.change // => 0
 * after.namesByChange // => {}
 * ```
 *
 * @category getters
 */
export const reviewFoldAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Omit a later matcher from the earlier review)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
   * import { reviewFoldAt } from "./DraftRows.projection.ts"
   *
   * const facts = [
   *   DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: "{}" }),
   *   DraftFact.cases.Matched.make({ matching: 1, change: 3, columns: "{}", by: O.some("ana"), byName: O.some("Ana") })
   * ]
   * const after = reviewFoldAt(2)(facts)
   *
   * after.namesByChange // => {}
   * ```
   */
  (change: number): (facts: ReadonlyArray<DraftFact>) => ReturnType<typeof foldAt>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Omit a later matcher from the earlier review)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
   * import { reviewFoldAt } from "./DraftRows.projection.ts"
   *
   * const facts = [
   *   DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: "{}" }),
   *   DraftFact.cases.Matched.make({ matching: 1, change: 3, columns: "{}", by: O.some("ana"), byName: O.some("Ana") })
   * ]
   * const after = reviewFoldAt(facts, 2)
   *
   * after.namesByChange // => {}
   * ```
   */
  (facts: ReadonlyArray<DraftFact>, change: number): ReturnType<typeof foldAt>
} = dual(2, (facts: ReadonlyArray<DraftFact>, change: number) => foldAt(factsThrough(facts, change)))

const foldAt = (facts: ReadonlyArray<DraftFact>) => {
  const known = knownOf(facts)
  return {
    own: R.map(known.own, ({ made, by }) => ({ ...made, by })),
    undone: ownUndone(facts),
    namesByChange: R.fromEntries(
      A.filterMap(
        facts,
        Filter.fromPredicateOption((fact) => {
          const name = DraftFact.guards.Own(fact)
            ? fact.actorName
            : DraftFact.guards.Group(fact) || DraftFact.guards.Matched(fact)
              ? fact.byName
              : O.none<string>()
          return O.map(name, (name) => [String(changeOf(fact)), name] as const)
        })
      )
    ),
    lastGroup: A.reduce([...groupOf(facts), ...undoneOf(facts)], 0, (last, fact) => Math.max(last, fact.change)),
    opening: HashSet.size(
      HashSet.fromIterable(
        A.map(
          A.filter(stoodOf(facts), (fact) => fact.standing === "Imported"),
          (fact) => fact.change
        )
      )
    ),
    groups: A.map(
      A.sort(
        A.filter(known.groups, (group) => group.undoneAt === 0),
        byChange
      ),
      ({ step, by, change, madeOn, parts }) => ({ step, by, change, madeOn, parts })
    )
  }
}

/**
 * What the matches of the import put out of force, and what each row then reads as, by `outOfForce`; with no file
 * held, by `outOfForceWithoutFile`.
 */
const foundOf: {
  (compared: ComparedForReview): (known: Known) => OutOfForce
  (known: Known, compared: ComparedForReview): OutOfForce
} = dual(2, (known: Known, compared: ComparedForReview): OutOfForce => {
  const made = DecisionsMade.make({
    own: R.map(known.own, (own) => own.made),
    groups: A.map(known.groups, (group) => ({
      change: group.change,
      undoneAt: group.undoneAt,
      madeOn: group.madeOn,
      parts: group.parts
    }))
  })
  return O.match(compared.table, {
    onNone: () => outOfForceWithoutFile(made),
    onSome: (table) => outOfForce({ ...compared, table, itemsOf: itemsOfRow, columnsAt: known.columnsAt, made })
  })
})

/**
 * What an Activity line says of the import's file: its name, its rows and its columns. With no file held, the line
 * names "no file", of no rows and no columns.
 */
const fileSays = (
  compared: ComparedForReview
): { readonly fileName: string; readonly rowCount: number; readonly columns: ReadonlyArray<StagedColumn> } =>
  O.match(compared.table, {
    onNone: () => ({ fileName: "no file", rowCount: 0, columns: [] }),
    onSome: (table) => ({ fileName: table.fileName, rowCount: table.rows.length, columns: table.columns })
  })

/**
 * The import's place: the last change it counted, unless an act on a group it counted has not brought its rows yet;
 * then the change before the first such one.
 */
const placeOf = (facts: ReadonlyArray<DraftFact>): number => {
  const counted = countedOf(facts)
  const brought = HashSet.fromIterable(A.map(groupOf(facts), (group) => group.change))
  const waiting = A.filterMap(counted, (fact) =>
    fact.group && !HashSet.has(brought, fact.change) ? Result.succeed(fact.change) : Result.failVoid
  )
  const last = A.reduce(counted, 0, (max, fact) => Math.max(max, fact.change))
  return A.isReadonlyArrayNonEmpty(waiting) ? A.min(waiting, Order.Number) - 1 : last
}

// Where every import stands before anything is said of it.
const opened: { readonly change: number; readonly standing: DraftStanding } = { change: -1, standing: "Open" }

/** Where the import stood at change `at`: the latest standing said by then; open, as staged, before any. */
const standingAt: {
  (at: number): (facts: ReadonlyArray<DraftFact>) => DraftStanding
  (facts: ReadonlyArray<DraftFact>, at: number): DraftStanding
} = dual(
  2,
  (facts: ReadonlyArray<DraftFact>, at: number): DraftStanding =>
    A.reduce(
      A.filter(stoodOf(facts), (fact) => fact.change <= at),
      opened,
      (latest, fact) => (fact.change > latest.change ? { change: fact.change, standing: fact.standing } : latest)
    ).standing
)

/** Whether the import was ever taken back. A take-back of an open import leaves it open, where a reopen opens a closed one. */
const wasTakenBack = (facts: ReadonlyArray<DraftFact>): boolean =>
  A.some(
    stoodOf(facts),
    ({ change, standing }) =>
      standing === "TakenBack" || (standing === "Open" && change > 0 && standingAt(facts, change - 1) === "Open")
  )

/** The facts one input adds, read from its event; `before` is what the import held before it. */
const factsOf: {
  (before: ReadonlyArray<DraftFact>): (input: DraftRowsInput) => ReadonlyArray<DraftFact>
  (input: DraftRowsInput, before: ReadonlyArray<DraftFact>): ReadonlyArray<DraftFact>
} = dual(2, (input: DraftRowsInput, before: ReadonlyArray<DraftFact>): ReadonlyArray<DraftFact> => {
  const counted = (change: number) => DraftFact.cases.Counted.make({ change, group: false })
  const stood: {
    (standing: DraftStanding): (change: number) => DraftFact
    (change: number, standing: DraftStanding): DraftFact
  } = dual(2, (change: number, standing: DraftStanding): DraftFact => DraftFact.cases.Stood.make({ change, standing }))
  return DraftRowsEvent.match(input.event, {
    ImportStaged: (event): ReadonlyArray<DraftFact> => [
      DraftFact.cases.Matched.make({ matching: 0, change: 0, columns: event.columns }),
      stood(0, "Open")
    ],
    ColumnMatched: (event) => [
      DraftFact.cases.Matched.make({
        matching: event.matching,
        change: event.change,
        columns: event.columns,
        by: O.some(event.by),
        byName: event.byName,
        operator: DisplayName.decodeOption(event.operator)
      }),
      counted(event.change)
    ],
    ActCounted: (event) => [
      DraftFact.cases.Own.make({
        row: event.row,
        act: event.change,
        step: event.step,
        label: event.label,
        notice: ActionNoticeText.encodeOption(event.notice),
        actor: event.actor,
        actorName: event.actorName,
        redoes: event.redoes,
        holds: event.holds,
        by: event.by,
        madeOn: event.madeOn,
        flags: event.flags
      }),
      counted(event.change)
    ],
    // An act on a group names itself the last in force; its undo names the one under it.
    GroupCounted: (event) =>
      event.top === event.change
        ? [
            DraftFact.cases.Counted.make({
              change: event.change,
              group: true,
              redoes: event.redoes
            })
          ]
        : [DraftFact.cases.Undone.make({ step: event.step, change: event.change }), counted(event.change)],
    GroupDecided: (event) => [
      DraftFact.cases.Group.make({
        step: event.step,
        change: event.change,
        by: event.by,
        byName: event.byName,
        madeOn: event.madeOn,
        label: event.label,
        notice: ActionNoticeText.encodeOption(event.notice),
        patch: event.patch,
        rows: event.rows
      })
    ],
    ImportConfirmed: (event) => [counted(event.change), stood(event.change, "Imported")],
    // A take-back of a reopened import leaves it open.
    ImportTakenBack: (event) => [
      counted(event.change),
      stood(event.change, standingAt(before, event.change - 1) === "Imported" ? "TakenBack" : "Open")
    ],
    ImportReopened: (event) => [counted(event.change), stood(event.change, "Open")],
    ImportRemoved: (event): ReadonlyArray<DraftFact> => [counted(event.change), stood(event.change, "Removed")]
  })
})

/** Every row a group names. */
const rowsOfGroup = (group: GroupKnown): ReadonlyArray<string> => A.flatMap(group.parts, (part) => part.rows)

/** The rows whose decision an input may change. */
const touchedBy: {
  (known: Known): (input: DraftRowsInput) => ReadonlyArray<string>
  (input: DraftRowsInput, known: Known): ReadonlyArray<string>
} = dual(2, (input: DraftRowsInput, known: Known): ReadonlyArray<string> => {
  const event = input.event
  const ofStep = (step: string) =>
    A.flatMap(
      A.filter(known.groups, (group) => group.step === step),
      rowsOfGroup
    )
  if (eventGuards.ActCounted(event)) return [event.row]
  if (eventGuards.GroupDecided(event)) return ofStep(event.step)
  if (eventGuards.GroupCounted(event)) return event.top === event.change ? [] : ofStep(event.step)
  if (eventGuards.ColumnMatched(event)) return A.dedupe([...R.keys(known.own), ...A.flatMap(known.groups, rowsOfGroup)])
  return []
})

/**
 * Answers, for a row, the act that last shaped it: the latest group in force laid over it after its own decision, else
 * that decision. The groups' rows are read once here, whatever the number of rows asked about.
 */
const shapingOf = (known: Known): ((row: string) => O.Option<{ readonly holds: number; readonly by: string }>) => {
  const inForce = A.sort(
    A.filter(known.groups, (group) => group.undoneAt === 0),
    byChange
  )
  // Laid in the order of their changes, so the latest group over a row is the one kept.
  const latest = HashMap.fromIterable(
    A.flatMap(inForce, (group) => A.map(rowsOfGroup(group), (row) => [row, group] as const))
  )
  return (row) => {
    const own = R.get(known.own, row)
    return HashMap.get(latest, row).pipe(
      O.filter((group) => !O.exists(own, (mine) => group.change <= mine.made.change)),
      O.map((group) => ({ holds: group.change, by: group.by })),
      O.orElse(() => O.map(own, (mine) => ({ holds: mine.made.change, by: mine.by })))
    )
  }
}

/** What a match recorded at `change`, of matching `matching`, took back: read from the facts made before it. */
const namedAt = (input: {
  readonly facts: ReadonlyArray<DraftFact>
  readonly compared: ComparedForReview
  readonly match: DraftFact.Matched
}): ReadonlyArray<TakenBack> =>
  A.filterMap(
    foundOf(knownOf([...factsThrough(input.facts, input.match.change - 1), input.match]), input.compared).takenBack,
    (part) => (part.matching === input.match.matching ? Result.succeed(TakenBack.make(part)) : Result.failVoid)
  )

/**
 * The "MatchedAColumn" line of a match whose place has passed, with what it took back and who made it: the name the
 * match recorded at the press; for a match that recorded none, the member record's name when the line is written, or "A
 * former member". None for a match recorded before its fact kept who made it, or whose columns, or those before it, do
 * not read: no field can be named.
 */
const matchedLineOf = (input: {
  readonly importId: string
  readonly facts: ReadonlyArray<DraftFact>
  readonly compared: ComparedForReview
  readonly names: R.ReadonlyRecord<string, string>
  readonly match: DraftFact.Matched
  readonly takenBack: ReadonlyArray<TakenBack>
}): O.Option<DraftMatchActivity> => {
  const { match } = input
  const earlier = A.last(
    A.sort(
      A.filter(matchedOf(input.facts), (fact) => fact.matching < match.matching),
      byMatching
    )
  )
  const before = O.flatMap(earlier, (fact) => ColumnsText.decodeOption(fact.columns))
  return O.flatMap(
    O.all({
      id: matchedLineId({ importId: input.importId, matching: match.matching }),
      by: match.by,
      before,
      after: ColumnsText.decodeOption(match.columns)
    }),
    ({ id, by, before, after }) => {
      const byName = match.byName.pipe(
        O.orElse(() => R.get(input.names, by)),
        O.getOrElse(() => formerMember)
      )
      const line = matchedLine({
        fileName: fileSays(input.compared).fileName,
        columns: fileSays(input.compared).columns,
        before,
        after,
        takenBack: input.takenBack
      })
      return O.some(
        DraftMatchActivity.make({
          id,
          by,
          byName,
          ...line,
          operator: match.operator
        })
      )
    }
  )
}

/** The inputs whose own line or start is made from the file: what needs settling at the start, its name, its rows. */
const saysFile = (input: DraftRowsInput): boolean =>
  eventGuards.ImportStaged(input.event) ||
  eventGuards.ImportReopened(input.event) ||
  eventGuards.ImportRemoved(input.event)

/**
 * Whether the file can change what a batch writes: an input of it says something of the file, or the import has two
 * matchings once the batch's facts are added.
 *
 * **Details**
 *
 * The matchings are counted in the facts, never told from the kind of event: a group's late count or rows can move the
 * place past a match an earlier batch brought, and that match is read for what it took back then. A match whose columns
 * do not read is counted too, so the file is read once too often and never once too seldom. With fewer than two,
 * `outOfForce` finds over any file what `outOfForceWithoutFile` finds, so the batch is written against no file.
 */
const readsFile = (input: {
  readonly stored: ReadonlyArray<DraftFact>
  readonly batch: ReadonlyArray<DraftRowsInput>
}): boolean =>
  A.some(input.batch, saysFile) ||
  matchedOf([...input.stored, ...A.flatMap(input.batch, factsOf(input.stored))]).length > 1

/**
 * What one import's batch writes: for each input in order, the facts it adds, the touched rows, its act on a row, what
 * the matches whose place it passed took back, Activity, and the place after it.
 *
 * **Details**
 *
 * The store makes a batch's writes all at once, so nobody reads a row or the history between two of them. The last write
 * therefore carries every touched row, as it reads after the whole batch, and the review history: the facts are read
 * once a batch, not once an input, and a row many of its acts touched is written once.
 *
 * @category getters
 */
export const writesOf = (input: {
  readonly organizationId: O.Option<string>
  readonly names: R.ReadonlyRecord<string, string>
  readonly stored: ReadonlyArray<DraftFact>
  readonly compared: ComparedForReview
  readonly batch: ReadonlyArray<DraftRowsInput>
}): ReadonlyArray<DraftWrite> => {
  const [end, placed] = A.mapAccum(
    input.batch,
    { facts: input.stored, organizationId: input.organizationId, after: placeOf(input.stored) },
    (prior, one) => {
      const added = factsOf(one, prior.facts)
      const facts = [...prior.facts, ...added]
      const after = placeOf(facts)
      const organizationId = eventGuards.ImportStaged(one.event)
        ? O.some(one.event.organizationId)
        : prior.organizationId
      return Tuple.make({ facts, organizationId, after }, { one, added, facts, before: prior.after, after })
    }
  )
  const known = knownOf(end.facts)
  const found = foundOf(known, input.compared)
  const shapedBy = shapingOf(known)
  const touched = A.fromIterable(HashSet.fromIterable(A.flatMap(input.batch, touchedBy(known))))
  const rows = A.map(touched, (row) => ({
    row,
    written: O.zipWith(R.get(found.reads, row), shapedBy(row), (decision, shaped) =>
      DecisionRow.make({ row: RowKey.make(row), decision, holds: shaped.holds, by: shaped.by })
    )
  }))
  // What the last write carries for the whole batch.
  const closing = (importId: ImportKey) => ({
    decisions: A.getSomes(A.map(rows, ({ written }) => written)),
    cleared: A.filterMap(rows, ({ row, written }) =>
      O.isNone(written) ? Result.succeed(RowKey.make(row)) : Result.failVoid
    ),
    decisionHistory: O.some(
      O.match(end.organizationId, {
        onNone: A.empty,
        onSome: (organizationId) =>
          decisionHistoryOf({ importId, organizationId, facts: end.facts, through: end.after })
      })
    )
  })
  return A.map(placed, ({ one, added, facts, before, after }, index) => {
    const passed = A.filter(
      matchedOf(facts),
      (match) => match.matching >= 1 && match.change > before && match.change <= after
    )
    const named = A.map(passed, (match) => namedAt({ facts, compared: input.compared, match }))
    const matched = A.getSomes(
      A.zipWith(passed, named, (match, takenBack) =>
        matchedLineOf({ importId: one.key.id, facts, compared: input.compared, names: input.names, match, takenBack })
      )
    )
    const event = one.event
    // Which input this is, with what that kind alone carries: a staging's start, a reopen's or a removal's line.
    const kind: DraftWriteKind = eventGuards.ImportStaged(event)
      ? StagedWrite.make({
          start: DraftStart.make({
            organizationId: event.organizationId,
            fileName: event.fileName,
            needsAtStart: needsAtStartOf(input.compared.table),
            activity: DraftUploadActivity.make({
              by: event.by,
              ...uploadedLine({ fileName: event.fileName, rowCount: event.rows }),
              operator: DisplayName.decodeOption(event.operator)
            })
          }),
          fromUpload: one.envelope.commandId === one.key.id
        })
      : eventGuards.ImportReopened(event)
        ? ReopenedWrite.make({
            activity: DraftActivity.make({
              by: event.by,
              ...reopenedLine({
                fileName: fileSays(input.compared).fileName,
                takenBack: standingAt(facts, event.change - 1) === "TakenBack"
              }),
              operator: DisplayName.decodeOption(event.operator)
            })
          })
        : eventGuards.ImportRemoved(event)
          ? RemovedWrite.make({
              activity: DraftActivity.make({
                by: event.by,
                ...removedLine({
                  fileName: fileSays(input.compared).fileName,
                  rowCount: fileSays(input.compared).rowCount,
                  takenBack: wasTakenBack(facts)
                }),
                operator: DisplayName.decodeOption(event.operator)
              })
            })
          : ActedWrite.make({})
    return DraftWrite.make({
      importId: one.key.id,
      kind,
      matched,
      place: placeOfInput(one),
      facts: added,
      ...(index === placed.length - 1
        ? closing(one.key.id)
        : { decisions: [], cleared: [], decisionHistory: O.none() }),
      history: eventGuards.ActCounted(event)
        ? [
            HistoryRow.make({
              change: event.change,
              step: event.step,
              row: event.row,
              label: event.label,
              holds: event.holds,
              by: event.by,
              actor: event.actor,
              flags: event.flags,
              madeOn: event.madeOn
            })
          ]
        : [],
      takenBack: A.flatten(named),
      at: DraftPlace.make({ change: after, standing: standingAt(facts, after) })
    })
  })
}

/**
 * `DraftRows` on the store `DraftStore` gives: each batch, one import's inputs in order, is read against the facts the
 * store holds for it and handed to the store as one write. Once the rows are written, each act is appended with its
 * original projection input so the stream can recognize a redelivery. Version 1, for the empty memory host; raise it
 * after the migration has emptied the store's rows and this projection's markers together: a replay over kept markers
 * writes nothing.
 *
 * **Gotchas**
 *
 * Events stored before command decoding can carry unreadable flags, patches, rows or columns. Their facts are kept
 * and left out of the reading, so the row reads as if the act had not been made. Failing the projection would
 * retry the same batch indefinitely.
 *
 * @category layers
 */
export const DraftRowsLive = DraftRows.toLayer(
  Effect.gen(function* () {
    const store = yield* DraftStore
    const acts = yield* ImportActs
    const sessions = yield* SessionLookup
    // The member record's name now of each member who made a match that recorded no name: what its line is named by.
    const namesNow = Effect.fn("DraftRows.namesNow")(function* (input: {
      readonly organizationId: O.Option<string>
      readonly facts: ReadonlyArray<DraftFact>
    }): Effect.fn.Return<R.ReadonlyRecord<string, string>, StorageUnavailable> {
      if (O.isNone(input.organizationId)) return R.empty<string, string>()
      const organizationId = input.organizationId.value
      const unnamed = A.dedupe(
        A.filterMap(
          matchedOf(input.facts),
          Filter.fromPredicateOption((fact) => (O.isNone(fact.byName) ? fact.by : O.none()))
        )
      )
      const found = yield* Effect.forEach(
        unnamed,
        (by) =>
          Effect.map(
            memberNow(sessions, { id: by, organizationId }),
            (member) => [by, O.map(member, (one) => one.name)] as const
          ),
        { concurrency: 1 }
      )
      return R.getSomes(R.fromEntries(found))
    })
    // Inputs none of which is written yet, read against the store once and written as one batch. The file is the
    // largest thing an import holds, so it is read only for a batch it can change the writes of.
    const writeUnwritten = Effect.fn("DraftRows.writeUnwritten")(function* (
      batch: ReadonlyArray<DraftRowsInput>
    ): Effect.fn.Return<void, StorageUnavailable> {
      const first = A.head(batch)
      if (O.isNone(first)) return
      const importId = first.value.key.id
      const stored = yield* store.facts(importId)
      const event = first.value.event
      const compared = readsFile({ stored, batch })
        ? yield* store.compared({
            importId,
            staging: eventGuards.ImportStaged(event) ? O.some(event) : O.none(),
            // The batch's own matchings are not stored yet, and what they take back is worked out from the file.
            matchings: A.map(matchedOf(A.flatMap(batch, factsOf(stored))), (fact) => fact.columns)
          })
        : noFile
      const organizationId = yield* store.organizationOf(importId)
      const names = yield* namesNow({
        organizationId: O.orElse(organizationId, () =>
          eventGuards.ImportStaged(event) ? O.some(event.organizationId) : O.none()
        ),
        facts: [...stored, ...A.flatMap(batch, (input) => factsOf(input, stored))]
      })
      yield* store.write(writesOf({ stored, compared, batch, organizationId, names }))
    }, storageInBackground)
    const write = Effect.fn("DraftRows.write")(function* (
      batch: ReadonlyArray<DraftRowsInput>
    ): Effect.fn.Return<void, StorageUnavailable> {
      const first = A.head(batch)
      if (O.isNone(first)) return
      // An input the batch holds twice is one: a second write would find the first one's marker and drop what it brings.
      const once = A.dedupeWith(batch, (one, other) => Eq.equals(placeOfInput(one), placeOfInput(other)))
      const left = yield* store.unwritten({ importId: first.value.key.id, places: A.map(once, placeOfInput) })
      const todo = A.filter(once, (input) => A.contains(left, placeOfInput(input)))
      const stagings = A.filter(todo, (input) => eventGuards.ImportStaged(input.event))
      const acted = A.filter(todo, (input) => !eventGuards.ImportStaged(input.event))
      const toRemoval = A.findFirstIndex(acted, (input) => eventGuards.ImportRemoved(input.event)).pipe(
        O.match({ onNone: () => acted.length, onSome: (at) => at + 1 })
      )
      // What is read changes at two inputs, so what follows either is read after it is written: a staging takes its
      // file from the upload it finishes, and a removal leaves nothing of the import to read.
      yield* Effect.forEach(
        [...A.map(stagings, A.of), A.take(acted, toRemoval), A.drop(acted, toRemoval)],
        writeUnwritten,
        { concurrency: 1, discard: true }
      )
      // A run that was cut off lost its appends, so each is made again whether or not its write was: the stream keeps
      // one entry an input.
      for (const input of batch) {
        if (!eventGuards.ImportStaged(input.event)) yield* acts.append(input, input.event)
      }
    }, storageInBackground)
    // Deletion is the only rewrite. Replace every append from this input with no entries.
    const rewrite = (batch: ReadonlyArray<DomainStream.Origin<typeof Import>>) =>
      Effect.forEach(batch, (input) => acts.rewrite(input), { concurrency: 1, discard: true })
    return { write, rewrite }
  }),
  { version: 1, batch: { size: inputsAtOnce } }
)
