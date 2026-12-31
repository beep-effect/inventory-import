/**
 * Where `DraftRows` writes what one import's review says: each row's decision as it reads now, the history of every
 * act on a row, the parts a match took back, the import's place, and the facts it reads them from. Read as a
 * namespace named `DraftStore`. It speaks the model's own words: a decision is the contract's `RowDecision`, a change
 * is the import's number for it, and the texts an act carries (a decision's flags, a group's patch and rows, the
 * columns) are kept as the events say them. What the stored tables make of any of it is the adapter's, at its layer.
 * Each write carries the place of the event it came from, so a write handed twice is written once: on D1 a marker row
 * keyed by that place, every other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import type { VersionedItem } from "../Item/values/VersionedItem.value.ts"
import type { ReviewTable, TableToReview } from "../Review/values/ReviewTable.value.ts"
import { $I } from "../internal/identity.ts"
import type { Change } from "../values/Change.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import type { DecisionStep } from "./values/DecisionStep.value.ts"
import type { DraftFact } from "./values/DraftFact.value.ts"
import type { DraftRead } from "./values/DraftRead.value.ts"
import type { DraftWrite } from "./values/DraftWrite.value.ts"
import type { InputPlace } from "./values/InputPlace.value.ts"
import type { UndoLevel } from "./values/UndoLevel.value.ts"

/**
 * What an import's review is compared against when a match is read: its staged file, the organization's stored items
 * under the file's keys, the rows the import itself created, and its suggestions. The file is none when the store holds
 * none for the import: a staged table has one column at least, so no file is not a table of none.
 *
 * **Details**
 *
 * `storedItems` are the items a cell of the file names, whatever its column, and `versioned` are the same items of the
 * same read with their ids, revisions and versions, which a confirm names. `takenKeys` are the SKU keys of every other
 * item of the organization, in order. A review reads an item's values only under a row's own cell, and of a SKU a
 * person typed only whether an item has it, so it reads as one over all the items, as long as it is given both.
 *
 * `table` holds the text of the cells a review can read and a marker for every other: the columns kept are those a
 * heading or a matching the import's facts hold gives to a field, and those of the matchings `compared` was asked with.
 *
 * @see {@link DraftComparedInFull} for the same with the whole file
 * @category models
 */
export type DraftCompared = {
  readonly table: O.Option<ReviewTable>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly versioned: ReadonlyArray<VersionedItem>
  readonly takenKeys: ReadonlyArray<string>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
}

/**
 * What `DraftCompared` holds, with the text of every cell of the file.
 *
 * **When to use**
 *
 * Use for what reads columns no field is matched to, such as the questions a model is asked about the file. A review
 * needs a `DraftCompared` alone, which holds far less of a wide file in memory.
 *
 * @category models
 */
export type DraftComparedInFull = Omit<DraftCompared, "table"> & {
  readonly table: O.Option<StagedTable>
}

/**
 * What a review reads of either: a `DraftCompared` or a `DraftComparedInFull`. Neither can be had back from it.
 *
 * @category models
 */
export type ComparedForReview = Omit<DraftCompared, "table"> & {
  readonly table: O.Option<TableToReview>
}

/**
 * Which import a comparison is asked about, and the staging it is written for when that is being projected.
 *
 * @category models
 */
export type ComparedAsked = {
  readonly importId: ImportKey
  readonly staging?: O.Option<Pick<ImportStaged.Event, "organizationId" | "by">>
}

/**
 * No file and nothing beside it: what an import the store holds no file for is compared against, and what a batch of
 * its events is written against when the file cannot change what is written.
 *
 * @category constants
 */
export const noFile: Omit<DraftCompared, "table"> & { readonly table: O.Option<never> } = {
  table: O.none(),
  storedItems: [],
  versioned: [],
  takenKeys: [],
  createdIds: [],
  suggestions: []
}

/**
 * The stored items an import's file names, before any of them is read: their SKU keys, and the read of some of them.
 *
 * **Details**
 *
 * `keys` are those of `DraftCompared`'s `storedItems` as they are now. `read` answers the items under the keys it is
 * given; one removed since the keys were read is left out.
 *
 * @category models
 */
export type NamedItems = {
  readonly keys: ReadonlyArray<string>
  readonly read: (keys: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<ItemFields>, StorageUnavailable>
}

/**
 * What `DraftStore` does.
 *
 * @category services
 */
export interface DraftStoreShape {
  /** The organization of the staged import, including before any act. */
  readonly organizationOf: (importId: ImportKey) => Effect.Effect<O.Option<string>, StorageUnavailable>
  /** One member's decisions, newest decision or undo first, strictly before the cursor when given. */
  readonly mySteps: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read a member’s history before they decide a row)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
     *
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: DraftStoreShape = yield* DraftStore
     *   return yield* service.mySteps("ana", 10, 5)(importId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(draftRowsMemory)))
     *
     * after // => []
     * ```
     */
    (
      by: string,
      before: number,
      take: number
    ): (self: ImportKey) => Effect.Effect<ReadonlyArray<DecisionStep>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read a member’s history before they decide a row)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
     *
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: DraftStoreShape = yield* DraftStore
     *   return yield* service.mySteps(importId, "ana", 10, 5)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(draftRowsMemory)))
     *
     * after // => []
     * ```
     */
    (
      self: ImportKey,
      by: string,
      before: number,
      take: number
    ): Effect.Effect<ReadonlyArray<DecisionStep>, StorageUnavailable>
  }
  /** The undo input for an actor's current decision, identified by its change. */
  readonly undoLevel: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Find whether a member can undo a missing decision)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import * as O from "effect/Option"
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
     *
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: DraftStoreShape = yield* DraftStore
     *   return yield* service.undoLevel("ana", 3)(importId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(draftRowsMemory)))
     *
     * O.isNone(after) // => true
     * ```
     */
    (by: string, change: Change): (self: ImportKey) => Effect.Effect<O.Option<UndoLevel>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Find whether a member can undo a missing decision)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import * as O from "effect/Option"
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
     * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
     *
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: DraftStoreShape = yield* DraftStore
     *   return yield* service.undoLevel(importId, "ana", 3)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(draftRowsMemory)))
     *
     * O.isNone(after) // => true
     * ```
     */
    (self: ImportKey, by: string, change: Change): Effect.Effect<O.Option<UndoLevel>, StorageUnavailable>
  }
  /** The facts earlier inputs of the import wrote, in any order. */
  readonly facts: (importId: ImportKey) => Effect.Effect<ReadonlyArray<DraftFact>, StorageUnavailable>
  /**
   * What the review is compared against, including the upload when its committed staging is being projected.
   *
   * **Details**
   *
   * It keeps the text of the columns the import's stored matchings give to a field, and reads those matchings itself.
   * So a caller asks this LAST, after the place (`read`) and the `facts` it reviews under: facts are only ever added,
   * and a review leaves out the matchings after its place, so each one it uses is then among those read here. A caller
   * that reviews under a matching that is not stored yet names it in `matchings`, as the text of its columns. A review
   * under a matching this did not know is a defect.
   */
  readonly compared: (
    input: ComparedAsked & { readonly matchings?: ReadonlyArray<string> }
  ) => Effect.Effect<DraftCompared, StorageUnavailable>
  /** What `compared` answers, with the text of every cell of the file: for what reads more of it than a review does. */
  readonly comparedInFull: (input: ComparedAsked) => Effect.Effect<DraftComparedInFull, StorageUnavailable>
  /**
   * The items `compared` answers whole, to be read a few at a time. None when the store holds no file for the import,
   * which is not the same as a file that names no item.
   */
  readonly itemsNamed: (input: ComparedAsked) => Effect.Effect<O.Option<NamedItems>, StorageUnavailable>
  /** What is written of the import: its start, rows, take-backs and place. */
  readonly read: (importId: ImportKey) => Effect.Effect<DraftRead, StorageUnavailable>
  /**
   * The places of one import that no write has been made for yet, in any order: what is left to do of a batch the
   * host hands again after a run that was cut off. Every place of an import the store does not hold is one.
   */
  readonly unwritten: (input: {
    readonly importId: ImportKey
    readonly places: ReadonlyArray<InputPlace>
  }) => Effect.Effect<ReadonlyArray<InputPlace>, StorageUnavailable>
  /**
   * Writes one import's writes, in order and all at once, each at most once by its place. On D1 a reopen moves only the
   * import's place, its change number and its standing, in the same batch as its Activity line and replay marker.
   * A removing write records Activity, then deletes the import's rows in foreign-key order. On D1 that is
   * importSuggestion, importDecision, importChunk, importDraftFact, importDecisionHistory, importDraftTakenBack, and
   * then importDraft. Activity and the marker survive.
   * A match's "MatchedAColumn" line is kept by its own key, whatever the place: handed again, it adds nothing.
   */
  readonly write: (writes: ReadonlyArray<DraftWrite>) => Effect.Effect<void, StorageUnavailable>
  /**
   * Deletes the pieces of an upload that ended at its deadline, and the upload's own row, at most once by the place
   * of its `UploadExpired`. An upload that was finished or cancelled first has no rows left, and nothing is deleted.
   * On D1 that is importUploadChunk, then importUpload, then the marker, each delete conditional on the marker's
   * absence.
   */
  readonly dropExpiredUpload: (expired: {
    readonly place: InputPlace
    readonly uploadId: ImportKey
    readonly organizationId: string
  }) => Effect.Effect<void, StorageUnavailable>
}

/**
 * Where an import's decisions, their history, what its matches took back and its place are stored, as `DraftRows`
 * writes them.
 *
 * **Details**
 *
 * `write` is handed one import's writes in the order of its inputs, and writes them as one batch: on D1 one batch per
 * import, never across imports. A write whose place was written before writes nothing, so a batch handed twice, whole
 * or in part, leaves what the first left.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read or write dies, and the host hands the batch again (decision 19).
 *
 * @category services
 */
export class DraftStore extends Context.Service<DraftStore, DraftStoreShape>()($I.id("DraftStore")) {}
