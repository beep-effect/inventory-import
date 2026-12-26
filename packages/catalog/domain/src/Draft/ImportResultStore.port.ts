/**
 * Where the Result step's numbers and rows are read from: what `ImportBatches` writes of a confirm, its rows' outcomes,
 * the values the form-only rules changed, and the history of the import's confirms and take-backs. Read as a namespace
 * named `ImportResultStore`. The one thing not to break: every read is of one organization's import, as the store's
 * rows are kept, so a store never hands one organization's rows to another; and nothing is counted before it is stored.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type * as Query from "@alchemy.run/domain/Query"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import type { StoredEvent } from "./values/StoredEvent.value.ts"
import type { FixedCounts, StoredResult } from "./values/StoredResult.value.ts"

/**
 * What `ImportResultStore` does.
 *
 * @category services
 */
export interface ImportResultStoreShape {
  /**
   * The import's latest confirm: its id, who and when, and once its items are written its rows' outcomes and what
   * the rules changed; not confirmed when no confirm of the import is stored for the organization.
   */
  readonly latest: (asked: {
    readonly importId: ImportKey
    readonly organizationId: string
  }) => Effect.Effect<StoredResult, StorageUnavailable>
  /**
   * What the form-only rules changed in the rows the confirm named wrote. None unless that confirm is the import's
   * latest here and its items are written, so an earlier confirm's counts are never given for it.
   */
  readonly fixed: (asked: {
    readonly importId: ImportKey
    readonly organizationId: string
    readonly confirm: string
  }) => Effect.Effect<O.Option<FixedCounts>, StorageUnavailable>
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
  /**
   * The import's confirms and take-backs in the order they happened, each with the counts and the time stored of it so
   * far. Empty when no confirm of the import is stored for the organization. No screen reads it yet: the import's view
   * still tells its history from the import store.
   */
  readonly history: (asked: {
    readonly importId: ImportKey
    readonly organizationId: string
  }) => Effect.Effect<ReadonlyArray<StoredEvent>, StorageUnavailable>
}

/**
 * Where the Result step's numbers and rows are read.
 *
 * **Gotchas**
 *
 * A store that cannot be reached fails `StorageUnavailable`.
 *
 * @category services
 */
export class ImportResultStore extends Context.Service<ImportResultStore, ImportResultStoreShape>()(
  $I.id("ImportResultStore")
) {}
