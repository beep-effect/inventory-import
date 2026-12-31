/**
 * `DraftStore` in memory: the twin a test runs `DraftRows` on. One state holds what the tables would, and a batch is
 * one pure step from a state to the next, as one import's batch on D1 is one atomic batch. The one thing not to break:
 * a write whose place is among the marks writes nothing, as the D1 batch's statements are conditional on its marker
 * row, and every write that is made leaves its mark.
 *
 * **Details**
 *
 * It keeps its own rows, not the drafts the other twins share (`Catalog.memory.ts`): those are the state
 * the other in-memory stores read and write. What a review is compared against is given
 * by the test (`compared`); an import it was not given is compared against a file with no columns, on which no match
 * moves a field. The stored items a confirm's digest names, with their ids and revisions, are given by the test too
 * (`stored`), beside the fields `compared` holds of them; an import it was not given has none.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TakenBack } from "../Import/values/TakenBack.value.ts"
import { VersionedItem } from "../Item/values/VersionedItem.value.ts"
import { tableForReview } from "../Review/ReviewTable.rules.ts"
import { storedUnderFile } from "../Review/StoredUnderFile.rules.ts"
import { $I } from "../internal/identity.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { RowKey } from "../values/RowKey.id.ts"
import type {
  ComparedAsked,
  DraftCompared,
  DraftComparedInFull,
  DraftStoreShape,
  NamedItems
} from "./DraftStore.port.ts"
import { DraftStore, noFile } from "./DraftStore.port.ts"
import { DecisionHistory } from "./values/DecisionHistory.value.ts"
import { DecisionRow } from "./values/DecisionRow.value.ts"
import type { DecisionStep } from "./values/DecisionStep.value.ts"
import { latestChange } from "./values/DecisionStep.value.ts"
import { DraftActivityLine } from "./values/DraftActivityLine.value.ts"
import { DraftFact } from "./values/DraftFact.value.ts"
import { DraftPlace } from "./values/DraftPlace.value.ts"
import { DraftRead } from "./values/DraftRead.value.ts"
import { DraftStart } from "./values/DraftStart.value.ts"
import { DraftWrite, DraftWriteKind } from "./values/DraftWrite.value.ts"
import { HistoryRow } from "./values/HistoryRow.value.ts"
import { InputPlace } from "./values/InputPlace.value.ts"
import type { UndoLevel } from "./values/UndoLevel.value.ts"

/**
 * The draft projection's in-memory records and write marks.
 *
 * **Details**
 *
 * What each draft holds in memory: its start and Activity, facts, row decisions, acts in the order written,
 * parts a match took back, its place, what its review is compared against, and the marks of completed writes.
 *
 * @see {@link DraftRowsState.Encoded} for fields such as `starts` and `activity`
 * @category models
 */
export class DraftRowsState extends S.Opaque<DraftRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    starts: S.HashMap(S.String, DraftStart).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    activity: S.HashMap(S.String, S.Array(DraftActivityLine)).pipe(
      S.withConstructorDefault(Effect.sync(HashMap.empty))
    ),
    decisionHistory: S.HashMap(S.String, S.Array(DecisionHistory)).pipe(
      S.withConstructorDefault(Effect.sync(HashMap.empty))
    ),
    facts: S.HashMap(S.String, S.Array(DraftFact)).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    decisions: S.HashMap(S.String, S.HashMap(RowKey, DecisionRow)).pipe(
      S.withConstructorDefault(Effect.sync(HashMap.empty))
    ),
    history: S.HashMap(S.String, S.Array(HistoryRow)).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    takenBack: S.HashMap(S.String, S.Array(TakenBack)).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    places: S.HashMap(S.String, DraftPlace).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    compared: S.HashMap(
      S.String,
      S.Struct({
        table: StagedTable,
        storedItems: S.Array(ItemFields),
        createdIds: S.Array(S.String),
        suggestions: S.Array(Suggestion)
      })
    ).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    stored: S.Array(S.Struct({ importId: S.String, item: StoredItem })).pipe(
      S.withConstructorDefault(Effect.sync(A.empty))
    ),
    marks: S.HashSet(InputPlace).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).pipe(
    $I.annotate("DraftRowsState", {
      description: "The draft projection's in-memory records and write marks."
    })
  )
) {
  static readonly empty = this.make({})
}
export declare namespace DraftRowsState {
  /**
   * The `DraftRowsState` shape as it is encoded.
   *
   * @see {@link DraftRowsState} for the schema that checks fields such as `starts` and `activity`
   * @category models
   */
  export interface Encoded {
    readonly starts: HashMap.HashMap<string, DraftStart.Encoded>
    readonly activity: HashMap.HashMap<string, ReadonlyArray<DraftActivityLine.Encoded>>
    readonly decisionHistory: HashMap.HashMap<string, ReadonlyArray<DecisionHistory.Encoded>>
    readonly facts: HashMap.HashMap<string, ReadonlyArray<DraftFact.Encoded>>
    readonly decisions: HashMap.HashMap<string, HashMap.HashMap<RowKey.Encoded, DecisionRow.Encoded>>
    readonly history: HashMap.HashMap<string, ReadonlyArray<HistoryRow.Encoded>>
    readonly takenBack: HashMap.HashMap<string, ReadonlyArray<TakenBack.Encoded>>
    readonly places: HashMap.HashMap<string, DraftPlace.Encoded>
    readonly compared: HashMap.HashMap<
      string,
      {
        readonly table: StagedTable.Encoded
        readonly storedItems: ReadonlyArray<ItemFields.Encoded>
        readonly createdIds: ReadonlyArray<string>
        readonly suggestions: ReadonlyArray<Suggestion.Encoded>
      }
    >
    readonly stored: ReadonlyArray<{ readonly importId: string; readonly item: StoredItem.Encoded }>
    readonly marks: HashSet.HashSet<InputPlace.Encoded>
  }
}

/**
 * Nothing written, nothing compared against.
 *
 * @category constants
 */
export const emptyDrafts: DraftRowsState = DraftRowsState.empty

/** Where an import nothing was written for stands: as staged. */
const asStaged = DraftPlace.make({ change: 0, standing: "Open" })

/** The rows of an import, by their key, so a read answers them in one order. */
const byRow = Order.mapInput(Order.String, (row: DecisionRow): string => row.row)

/** The same part named twice is one. */
const samePart: {
  (b: TakenBack): (a: TakenBack) => boolean
  (a: TakenBack, b: TakenBack): boolean
} = dual(
  2,
  (a: TakenBack, b: TakenBack): boolean =>
    a.rowId === b.rowId &&
    a.field === b.field &&
    a.kind === b.kind &&
    a.matching === b.matching &&
    Eq.equals(a.group, b.group)
)

/** The list kept under `key`, with `more` after it. */
const appended: {
  <A>(
    key: string,
    more: ReadonlyArray<A>
  ): (map: HashMap.HashMap<string, ReadonlyArray<A>>) => HashMap.HashMap<string, ReadonlyArray<A>>
  <A>(
    map: HashMap.HashMap<string, ReadonlyArray<A>>,
    key: string,
    more: ReadonlyArray<A>
  ): HashMap.HashMap<string, ReadonlyArray<A>>
} = dual(
  3,
  <A>(
    map: HashMap.HashMap<string, ReadonlyArray<A>>,
    key: string,
    more: ReadonlyArray<A>
  ): HashMap.HashMap<string, ReadonlyArray<A>> =>
    HashMap.modifyAt(map, key, (was) =>
      was.pipe(O.match({ onNone: () => more, onSome: (list) => A.appendAll(list, more) }), O.some)
    )
)

/** One write made on the state, as its statements are on D1. */
const applied: {
  (write: DraftWrite): (state: DraftRowsState) => DraftRowsState
  (state: DraftRowsState, write: DraftWrite): DraftRowsState
} = dual(2, (state: DraftRowsState, write: DraftWrite): DraftRowsState => {
  const key = write.importId
  const rowsWas = state.decisions.pipe(HashMap.get(key), O.getOrElse(HashMap.empty<RowKey, DecisionRow>))
  const rows = A.reduce(
    write.cleared,
    A.reduce(write.decisions, rowsWas, (rows, decision) => HashMap.set(rows, decision.row, decision)),
    (rows, row) => HashMap.remove(rows, row)
  )
  const namedWas = state.takenBack.pipe(HashMap.get(key), O.getOrElse(A.empty<TakenBack>))
  const named = A.reduce(write.takenBack, namedWas, (list, part) =>
    A.some(list, (one) => samePart(one, part)) ? list : A.append(list, part)
  )
  const activity = DraftWrite.linesOf(write)
  const next: DraftRowsState = Struct.assign(state, {
    starts: O.match(DraftWrite.startOf(write), {
      onNone: () => state.starts,
      onSome: (start) => HashMap.set(state.starts, key, start)
    }),
    activity: A.isReadonlyArrayNonEmpty(activity) ? appended(state.activity, key, activity) : state.activity,
    decisionHistory: O.match(write.decisionHistory, {
      onNone: () => state.decisionHistory,
      onSome: (history) => HashMap.set(state.decisionHistory, key, history)
    }),
    facts: appended(state.facts, key, write.facts),
    decisions: HashMap.set(state.decisions, key, rows),
    history: appended(state.history, key, write.history),
    takenBack: HashMap.set(state.takenBack, key, named),
    places: HashMap.set(state.places, key, write.at)
  })
  if (!DraftWriteKind.guards.Removed(write.kind)) return next
  return Struct.assign(next, {
    starts: HashMap.remove(next.starts, key),
    decisionHistory: HashMap.remove(next.decisionHistory, key),
    facts: HashMap.remove(next.facts, key),
    decisions: HashMap.remove(next.decisions, key),
    history: HashMap.remove(next.history, key),
    takenBack: HashMap.remove(next.takenBack, key),
    places: HashMap.remove(next.places, key),
    compared: HashMap.remove(next.compared, key),
    stored: A.filter(next.stored, (entry) => entry.importId !== key)
  })
})

/**
 * The "MatchedAColumn" lines a write names, each kept once by its own key, as D1's `ON CONFLICT DO NOTHING` keeps
 * them: not by the write's mark, so the key alone is what stops a second line.
 */
const matchedLines: {
  (write: DraftWrite): (state: DraftRowsState) => DraftRowsState
  (state: DraftRowsState, write: DraftWrite): DraftRowsState
} = dual(2, (state: DraftRowsState, write: DraftWrite): DraftRowsState => {
  const held = state.activity.pipe(HashMap.get(write.importId), O.getOrElse(A.empty))
  if (A.isReadonlyArrayEmpty(write.matched)) return state
  const fresh = A.filter(
    A.dedupeWith(write.matched, (one, other) => one.id === other.id),
    (line) => !A.some(held, (one) => DraftActivityLine.guards.Match(one) && one.id === line.id)
  )
  return A.isReadonlyArrayEmpty(fresh)
    ? state
    : Struct.assign(state, { activity: appended(state.activity, write.importId, fresh) })
})

/**
 * One write, made once: a write whose place is marked leaves the state as it is, and any other is made and marked.
 *
 * @category combinators
 */
export const writeOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Ignore a replay of the same staging write)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import { emptyDrafts } from "@inventory/catalog-domain/Draft/DraftStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { DraftWrite, StagedWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
   * import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
   * import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
   * import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import { writeOnce } from "@inventory/catalog-domain/Draft/DraftStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const write = DraftWrite.make({
   *   importId,
   *   kind: StagedWrite.make({
   *     fromUpload: false,
   *     start: DraftStart.make({
   *       organizationId: "org-1", fileName: "bolts.csv", needsAtStart: 0,
   *       activity: DraftUploadActivity.make({ by: "ana", action: "UploadedAFile", detail: "bolts.csv" })
   *     })
   *   }),
   *   place: InputPlace.make({ stream: `Import/${importId}`, seq: 1 }),
   *   at: DraftPlace.make({ change: 0, standing: "Open" }),
   *   decisionHistory: O.some([]), facts: [], decisions: [], cleared: [], history: [], takenBack: []
   * })
   * const after = writeOnce(write)(emptyDrafts)
   *
   * HashSet.size(after.marks) // => 1
   * writeOnce(after, write) === after // => true
   * ```
   */
  (write: DraftWrite): (state: DraftRowsState) => DraftRowsState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Ignore a replay of the same staging write)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import { emptyDrafts } from "@inventory/catalog-domain/Draft/DraftStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { DraftWrite, StagedWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
   * import { DraftStart } from "@inventory/catalog-domain/Draft/values/DraftStart.value"
   * import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
   * import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import { writeOnce } from "@inventory/catalog-domain/Draft/DraftStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const write = DraftWrite.make({
   *   importId,
   *   kind: StagedWrite.make({
   *     fromUpload: false,
   *     start: DraftStart.make({
   *       organizationId: "org-1", fileName: "bolts.csv", needsAtStart: 0,
   *       activity: DraftUploadActivity.make({ by: "ana", action: "UploadedAFile", detail: "bolts.csv" })
   *     })
   *   }),
   *   place: InputPlace.make({ stream: `Import/${importId}`, seq: 1 }),
   *   at: DraftPlace.make({ change: 0, standing: "Open" }),
   *   decisionHistory: O.some([]), facts: [], decisions: [], cleared: [], history: [], takenBack: []
   * })
   * const after = writeOnce(emptyDrafts, write)
   *
   * HashSet.size(after.marks) // => 1
   * writeOnce(after, write) === after // => true
   * ```
   */
  (state: DraftRowsState, write: DraftWrite): DraftRowsState
} = dual(2, (state: DraftRowsState, write: DraftWrite): DraftRowsState => {
  // The mark a write leaves is its place: its event's stream and number, as the D1 marker row is keyed.
  const mark = write.place
  const lined = matchedLines(state, write)
  return HashSet.has(lined.marks, mark)
    ? lined
    : Struct.assign(applied(lined, write), { marks: HashSet.add(lined.marks, mark) })
})

/**
 * What `DraftRowsMemory` holds: the state the twin keeps, as one `Ref`.
 *
 * @category services
 */
export interface DraftRowsMemoryShape {
  /** The drafts and Activity, as the last batch left them. */
  readonly ref: Ref.Ref<DraftRowsState>
}

/**
 * The state the twin keeps. A test reads it to see what `DraftRows` stored, and gives it what a review is compared
 * against.
 *
 * @category services
 */
export class DraftRowsMemory extends Context.Service<DraftRowsMemory, DraftRowsMemoryShape>()(
  $I.id("DraftRowsMemory")
) {
  /** Nothing written. */
  static readonly layer: Layer.Layer<DraftRowsMemory> = Layer.effect(
    DraftRowsMemory,
    Effect.gen(function* () {
      const ref: DraftRowsMemoryShape["ref"] = yield* Ref.make(DraftRowsState.empty)
      return DraftRowsMemory.of({ ref })
    })
  )
}

/**
 * `DraftStore` in memory: a batch is made in order, all at once.
 *
 * @category layers
 */
export const DraftStoreMemory: Layer.Layer<DraftStore, never, DraftRowsMemory> = Layer.effect(
  DraftStore,
  Effect.gen(function* () {
    const { ref } = yield* DraftRowsMemory
    const organizationOf: DraftStoreShape["organizationOf"] = Effect.fn("DraftStore.organizationOf")(function* (
      importId: string
    ): Effect.fn.Return<O.Option<string>> {
      const state = yield* Ref.get(ref)
      return state.starts.pipe(
        HashMap.get(importId),
        O.map((start) => start.organizationId)
      )
    })
    const facts: DraftStoreShape["facts"] = Effect.fn("DraftStore.facts")(function* (
      importId: string
    ): Effect.fn.Return<ReadonlyArray<DraftFact>> {
      const state = yield* Ref.get(ref)
      return state.facts.pipe(HashMap.get(importId), O.match({ onNone: A.empty<DraftFact>, onSome: identity }))
    })
    const comparedInFull: DraftStoreShape["comparedInFull"] = Effect.fn("DraftStore.comparedInFull")(function* ({
      importId
    }: ComparedAsked): Effect.fn.Return<DraftComparedInFull> {
      const state = yield* Ref.get(ref)
      return state.compared.pipe(
        HashMap.get(importId),
        O.match({
          onNone: () => noFile,
          onSome: (held) => {
            const table = O.some(held.table)
            const stored = A.filter(state.stored, (entry) => entry.importId === importId)
            return {
              ...held,
              table,
              ...storedUnderFile({ table, storedItems: held.storedItems }),
              // The items the test gave whole have no version: nothing here holds the model's rows of them.
              versioned: A.map(stored, ({ item }) => VersionedItem.make({ stored: item, version: O.none() }))
            }
          }
        })
      )
    })
    const compared: DraftStoreShape["compared"] = blankedFrom({ facts, comparedInFull })
    const itemsNamed: DraftStoreShape["itemsNamed"] = Effect.fn("DraftStore.itemsNamed")(function* (
      asked: Parameters<DraftStoreShape["itemsNamed"]>[0]
    ): Effect.fn.Return<O.Option<NamedItems>, StorageUnavailable> {
      const { storedItems, table } = yield* comparedInFull(asked)
      return O.map(table, () => ({
        keys: A.map(storedItems, skuKey),
        read: (keys: ReadonlyArray<string>) =>
          Effect.succeed(A.filter(storedItems, (item) => A.contains(keys, skuKey(item))))
      }))
    })
    const unwritten: DraftStoreShape["unwritten"] = Effect.fn("DraftStore.unwritten")(function* ({
      places
    }: Parameters<DraftStoreShape["unwritten"]>[0]): Effect.fn.Return<ReadonlyArray<InputPlace>> {
      const { marks } = yield* Ref.get(ref)
      return A.filter(places, (place) => !HashSet.has(marks, place))
    })
    const write: DraftStoreShape["write"] = Effect.fn("DraftStore.write")(function* (
      writes: ReadonlyArray<DraftWrite>
    ): Effect.fn.Return<void> {
      yield* Ref.update(ref, (state) => A.reduce(writes, state, writeOnce))
    })
    const read: DraftStoreShape["read"] = Effect.fn("DraftStore.read")(function* (
      importId: string
    ): Effect.fn.Return<DraftRead> {
      const state = yield* Ref.get(ref)
      const rows = state.decisions.pipe(
        HashMap.get(importId),
        O.match({
          onNone: A.empty<DecisionRow>,
          onSome: (rows) => rows.pipe(HashMap.values, A.fromIterable, A.sort(byRow))
        })
      )
      return DraftRead.make({
        start: HashMap.get(state.starts, importId),
        decisions: rows,
        takenBack: state.takenBack.pipe(
          HashMap.get(importId),
          O.match({ onNone: A.empty<TakenBack>, onSome: identity })
        ),
        place: state.places.pipe(HashMap.get(importId), O.match({ onNone: () => asStaged, onSome: identity }))
      })
    })
    const mySteps: DraftStoreShape["mySteps"] = dual(
      4,
      Effect.fn("DraftStore.mySteps")(function* (
        self: string,
        by: string,
        before: number,
        take: number
      ): Effect.fn.Return<ReadonlyArray<DecisionStep>> {
        const state = yield* Ref.get(ref)
        const history = state.decisionHistory.pipe(HashMap.get(self), O.getOrElse(A.empty<DecisionHistory>))
        const entries = A.map(
          A.filter(history, (step) => step.by === by && latestChange(step.entry) < before),
          (step) => step.entry
        )
        return A.take(A.sort(entries, Order.mapInput(Order.flip(Order.Number), latestChange)), take)
      })
    )
    const undoLevel: DraftStoreShape["undoLevel"] = dual(
      3,
      Effect.fn("DraftStore.undoLevel")(function* (
        self: string,
        by: string,
        change: number
      ): Effect.fn.Return<O.Option<UndoLevel>> {
        const state = yield* Ref.get(ref)
        const history = state.decisionHistory.pipe(HashMap.get(self), O.getOrElse(A.empty<DecisionHistory>))
        const found = A.findFirst(history, (step) => step.by === by && step.entry.change === change)
        return O.flatMap(found, (step) => step.under)
      })
    )
    // The twin holds no pieces: an upload's rows are the import store's, and the model already refuses a finish of
    // an upload that expired. So the twin has nothing to delete.
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = () => Effect.void
    return DraftStore.of({
      organizationOf,
      mySteps,
      undoLevel,
      facts,
      compared,
      comparedInFull,
      itemsNamed,
      read,
      unwritten,
      write,
      dropExpiredUpload
    })
  })
)

/**
 * `DraftStore` in memory with its own empty state, which a test reads through `DraftRowsMemory`.
 *
 * @category layers
 */
export const draftRowsMemory: Layer.Layer<DraftStore | DraftRowsMemory> = DraftStoreMemory.pipe(
  Layer.provideMerge(DraftRowsMemory.layer)
)

/**
 * `compared` from the whole file, as D1 makes it from the pieces: the file is read whole, then the matchings stored by
 * then, and each cell no review under one of them or under those asked with can read becomes a marker.
 */
const blankedFrom = (drafts: Pick<DraftStoreShape, "facts" | "comparedInFull">): DraftStoreShape["compared"] =>
  Effect.fn("DraftStore.compared")(function* ({
    matchings: alsoUnder,
    ...asked
  }: Parameters<DraftStoreShape["compared"]>[0]): Effect.fn.Return<DraftCompared, StorageUnavailable> {
    const full = yield* drafts.comparedInFull(asked)
    const facts = yield* drafts.facts(asked.importId)
    const stored = A.map(A.filter(facts, DraftFact.guards.Matched), (fact) => fact.columns)
    const matchings = A.appendAll(stored, O.fromUndefinedOr(alsoUnder).pipe(O.toArray, A.flatten))
    const keys = [...A.map(full.storedItems, skuKey), ...full.takenKeys]
    const table = O.map(full.table, (whole) => tableForReview({ table: whole, matchings, keys }))
    return { ...full, table }
  })

/**
 * The comparisons of `drafts` that answer the items `read` gives now, with their versions, split over the file as D1 splits
 * them. `read` is given the SKU keys of the items the test gave the import.
 *
 * **When to use**
 *
 * Use when a test changes the stored items between two reads of a press, or stages what the press compared with. Put
 * both over the ones of `drafts`, so that a review and the suggestion pass see the same items.
 *
 * @category constructors
 */
export const comparedWith = ({
  drafts,
  read
}: {
  readonly drafts: DraftStoreShape
  readonly read: (asked: {
    readonly importId: ImportKey
    readonly keys: ReadonlyArray<string>
  }) => Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
}): Pick<DraftStoreShape, "compared" | "comparedInFull"> => {
  const comparedInFull: DraftStoreShape["comparedInFull"] = Effect.fn("DraftStore.comparedWith")(function* (
    asked: ComparedAsked
  ): Effect.fn.Return<DraftComparedInFull, StorageUnavailable> {
    const held = yield* drafts.comparedInFull(asked)
    const keys = [...A.map(held.storedItems, skuKey), ...held.takenKeys]
    const versioned = yield* read({ importId: asked.importId, keys })
    const split = storedUnderFile({
      table: held.table,
      storedItems: A.map(versioned, ({ stored }) => fieldsOf(stored))
    })
    const under = A.map(split.storedItems, skuKey)
    return {
      ...held,
      ...split,
      versioned: A.filter(versioned, ({ stored }) => A.contains(under, skuKey(stored)))
    }
  })
  const compared: DraftStoreShape["compared"] = blankedFrom({ facts: drafts.facts, comparedInFull })
  return { compared, comparedInFull }
}
