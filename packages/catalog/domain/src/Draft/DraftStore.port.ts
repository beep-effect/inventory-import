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
import type * as O from "effect/Option"

import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import type { Change } from "../values/Change.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import type { DecisionStep } from "./values/DecisionStep.value.ts"
import type { DraftFact } from "./values/DraftFact.value.ts"
import type { DraftRead } from "./values/DraftRead.value.ts"
import type { DraftWrite } from "./values/DraftWrite.value.ts"
import type { UndoLevel } from "./values/UndoLevel.value.ts"

/**
 * What an import's review is compared against when a match is read: its staged file, the organization's stored items
 * under the file's keys, the rows the import itself created, and its suggestions. The file is none when the store holds
 * none for the import: a staged table has one column at least, so no file is not a table of none.
 *
 * @category models
 */
export type DraftCompared = {
  readonly table: O.Option<StagedTable>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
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
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     *
     * const request = (service: DraftStoreShape, self: Parameters<DraftStoreShape["mySteps"]>[0], by: Parameters<DraftStoreShape["mySteps"]>[1], before: Parameters<DraftStoreShape["mySteps"]>[2], take: Parameters<DraftStoreShape["mySteps"]>[3]) => service.mySteps(by, before, take)(self)
     *
     * typeof request
     * // => "function"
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
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     *
     * const request = (service: DraftStoreShape, self: Parameters<DraftStoreShape["mySteps"]>[0], by: Parameters<DraftStoreShape["mySteps"]>[1], before: Parameters<DraftStoreShape["mySteps"]>[2], take: Parameters<DraftStoreShape["mySteps"]>[3]) => service.mySteps(self, by, before, take)
     *
     * typeof request
     * // => "function"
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
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     *
     * const request = (service: DraftStoreShape, self: Parameters<DraftStoreShape["undoLevel"]>[0], by: Parameters<DraftStoreShape["undoLevel"]>[1], change: Parameters<DraftStoreShape["undoLevel"]>[2]) => service.undoLevel(by, change)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (by: string, change: Change): (self: ImportKey) => Effect.Effect<O.Option<UndoLevel>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
     *
     * const request = (service: DraftStoreShape, self: Parameters<DraftStoreShape["undoLevel"]>[0], by: Parameters<DraftStoreShape["undoLevel"]>[1], change: Parameters<DraftStoreShape["undoLevel"]>[2]) => service.undoLevel(self, by, change)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (self: ImportKey, by: string, change: Change): Effect.Effect<O.Option<UndoLevel>, StorageUnavailable>
  }
  /** The facts earlier inputs of the import wrote, in any order. */
  readonly facts: (importId: ImportKey) => Effect.Effect<ReadonlyArray<DraftFact>, StorageUnavailable>
  /** What the review is compared against, including the upload when its committed staging is being projected. */
  readonly compared: (input: {
    readonly importId: ImportKey
    readonly staging?: O.Option<Pick<ImportStaged.Event, "organizationId" | "by">>
  }) => Effect.Effect<DraftCompared, StorageUnavailable>
  /** What is written of the import: its start, rows, take-backs and place. */
  readonly read: (importId: ImportKey) => Effect.Effect<DraftRead, StorageUnavailable>
  /**
   * Writes one import's writes, in order, each at most once by its place. A removing write records Activity, then
   * deletes the import's rows in foreign-key order. On D1 that is importSuggestion, importDecision, importChunk,
   * importChange, importOutcome, importReplaced, importBatch, and then importDraft. Activity and the marker survive.
   * A match's "MatchedAColumn" line is kept by its own key, whatever the place: handed again, it adds nothing.
   */
  readonly write: (writes: ReadonlyArray<DraftWrite>) => Effect.Effect<void, StorageUnavailable>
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
export class DraftStore extends Context.Service<DraftStore, DraftStoreShape>()(
  "@inventory/catalog-domain/Draft/DraftStore.port/DraftStore"
) {}
