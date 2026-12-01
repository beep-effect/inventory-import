/**
 * Where the Result step's numbers and rows are read from: what `ImportBatches` writes of a confirm, its rows' outcomes
 * and the values the form-only rules changed. Read as a namespace named `ImportResultStore`. The one thing not to
 * break: every read is of one organization's import, as the store's rows are kept, so a store never hands one
 * organization's rows to another; and nothing is counted before it is stored (Benjamin, 2026-11-29, "No counts until
 * written").
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type * as Query from "@alchemy.run/domain/Query"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportKey } from "../values/ImportKey.id.ts"
import type { StoredResult } from "./ImportResult.rules.ts"

/**
 * What `ImportResultStore` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface ImportResultStoreShape {
  /**
   * The import's latest confirm: who and when, and once its items are written its rows' outcomes and what the rules
   * changed. None when no confirm of the import is stored for the organization.
   */
  readonly latest: (asked: {
    readonly importId: ImportKey
    readonly organizationId: string
  }) => Effect.Effect<O.Option<StoredResult>, StorageUnavailable>
  /**
   * One page of the import's rows with their outcome and reason, by row then part. Empty, with no cursor, until the
   * latest confirm's items are written.
   */
  readonly outcomes: (asked: {
    readonly importId: ImportKey
    readonly organizationId: string
    readonly after: string | undefined
    readonly take: number
  }) => Effect.Effect<Query.Page<RowOutcome>, StorageUnavailable>
}

/**
 * Where the Result step's numbers and rows are read.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot read dies.
 *
 * @category services
 * @since 0.0.0
 */
export class ImportResultStore extends Context.Service<ImportResultStore, ImportResultStoreShape>()(
  "@inventory/catalog-domain/Draft/ImportResultStore.port/ImportResultStore"
) {}
