/**
 * Where `PastImports` and `ImportChanges` read the organization's confirmed imports and the values its imports wrote.
 * Read as a namespace named `ImportListStore`. Both read today's tables: the first with the statement
 * `ImportStore`'s `listPast` runs, `importDraft` joined to its last `importBatch` with the items counted from `item` as
 * stored now, the second with `importChange` joined to its draft and its confirm. The one thing not to break: a list
 * holds one organization's lines only, the one the caller names.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { PastImportListQuery } from "./values/PastImportListQuery.value.ts"

// An import today's tables hold no confirm of is read from the tables `ImportBatches` writes, so both lists keep it as
// it was.

/**
 * What `ImportListStore` does.
 *
 * @category services
 */
export interface ImportListStoreShape {
  /**
   * The organization's imports that were confirmed at least once, last confirmed first, at most `limit`, each with how
   * many items in the system came from it now, and how many such imports there are in all.
   */
  readonly past: (
    query: PastImportListQuery
  ) => Effect.Effect<{ readonly imports: ReadonlyArray<PastImport>; readonly total: number }, StorageUnavailable>
  /** Every changed value the organization's imports wrote, newest import first, at most 5,000 on D1. */
  readonly changes: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<ChangeRecord>, StorageUnavailable>
}

/**
 * Where the confirmed imports and the values imports wrote are listed.
 *
 * @category services
 */
export class ImportListStore extends Context.Service<ImportListStore, ImportListStoreShape>()(
  $I.id("ImportListStore")
) {}
