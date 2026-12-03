/**
 * Where `ImportBatches` writes what a confirm and a take-back did: the confirm's row, each row's outcome, the values
 * it changed, its counts and its line of Activity. Read as a namespace named `ImportBatchStore`. The one thing not to
 * break: nothing is counted before it is stored. A confirm is written as writing with no count; its outcomes, changed
 * values, counts and line are written once its items are, from what the saga that wrote them reports it did (Benjamin,
 * 2026-11-29, "No counts until written"); a take-back is written as who and when until its walk has stored what it did, and then its counts, its rows' outcomes and its line, from what the walk reports it did (Benjamin, 2026-11-30).
 * Each write carries the place of the event it came from, so a write handed twice is written once: on D1 a marker row
 * keyed by that place, every other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { BatchConfirmed } from "./values/BatchConfirmed.value.ts"
import type { BatchStaged } from "./values/BatchStaged.value.ts"
import type { BatchTookBack } from "./values/BatchTookBack.value.ts"
import type { BatchWalked } from "./values/BatchWalked.value.ts"
import type { BatchWritten } from "./values/BatchWritten.value.ts"

/**
 * What `ImportBatchStore` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface ImportBatchStoreShape {
  /** Keeps the import's organization and file name, which its lines name. */
  readonly staged: (write: BatchStaged) => Effect.Effect<void, StorageUnavailable>
  /** Records a confirm as writing: who, when, under which plan, and no count. */
  readonly confirmed: (write: BatchConfirmed) => Effect.Effect<void, StorageUnavailable>
  /**
   * Once the plan's items are written: every row's outcome, the values changed, the batch's counts and its "Imported
   * items" line, from what the saga reports it did (`write.done`): its created and replaced counts, and each row it
   * skipped, a `changedSince` row not imported (the item changed after the confirm, and the other person's edit
   * stays), an `alreadyThere` row already there. The store reads the plan by its key, who confirmed from the batch it wrote, and the file name from the staging it kept.
   */
  readonly written: (write: BatchWritten) => Effect.Effect<void, StorageUnavailable>
  /** Marks every confirm of the import in force taken back, by whom and when, with no count yet. */
  readonly tookBack: (write: BatchTookBack) => Effect.Effect<void, StorageUnavailable>
  /**
   * Once the take-back's items are walked: the take-back's counts on every confirm it reversed, each kept row named
   * with why, every other row those confirms wrote marked taken back, and the "Took back an import" line, stamped
   * when the walk was recorded, from what the walk reports it did (`write.walk`).
   */
  readonly walked: (write: BatchWalked) => Effect.Effect<void, StorageUnavailable>
}

/**
 * Where the confirms of imports, their outcomes, changed values and lines are stored, as `ImportBatches` writes them.
 *
 * **Details**
 *
 * Each method is handed one event's write and writes it as one batch: on D1 one batch per event. A write whose place
 * was written before writes nothing.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read or write dies, and the host hands the batch again (decision 19).
 *
 * @category services
 * @since 0.0.0
 */
export class ImportBatchStore extends Context.Service<ImportBatchStore, ImportBatchStoreShape>()(
  "@inventory/catalog-domain/Draft/ImportBatchStore.port/ImportBatchStore"
) {}
