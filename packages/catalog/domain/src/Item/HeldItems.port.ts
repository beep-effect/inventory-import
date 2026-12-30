/**
 * Where the walk of a take-back reads what an import's confirms wrote and a take-back can still reach: the items they
 * created that are still stored, and the replaces that are not put back. Read as a namespace named `HeldItems`. It
 * reads what `ItemRows` stored (on D1 the `itemRow` and `itemRowCopy` tables, by the import), never the confirm's plan:
 * a plan says what a confirm meant to write, these say what it wrote, and a replace's copy holds the record a take-back
 * puts back, which no plan does.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import type { HeldCreate } from "./values/HeldCreate.value.ts"
import type { HeldReplace } from "./values/HeldReplace.value.ts"

/**
 * The import a read is of, and the organization it is read for.
 *
 * @category models
 */
export interface HeldKey {
  readonly organizationId: string
  readonly importId: ImportKey
}

/**
 * The replace a copy is of: the item and the version the replace made.
 *
 * @category models
 */
export type ReplaceOf = Pick<HeldReplace, "item" | "replacedBy">

/**
 * What `HeldItems` does.
 *
 * **Details**
 *
 * Both lists are read a page at a time, and a page starts after a record that is named, never after a count: a record
 * written, changed or gone between two pages moves no other record into a page twice or past one. An empty page means
 * the list is done.
 *
 * @category services
 */
export interface HeldItemsShape {
  /** The import's next `take` replaces not put back, the latest written first: those written before `before`. */
  readonly replaced: (
    page: HeldKey & { readonly before: O.Option<ReplaceOf>; readonly take: number }
  ) => Effect.Effect<ReadonlyArray<HeldReplace>, StorageUnavailable>
  /** The next `take` stored items the import's confirms created, by item: those after the item `after`. */
  readonly created: (
    page: HeldKey & { readonly after: O.Option<HeldCreate["item"]>; readonly take: number }
  ) => Effect.Effect<ReadonlyArray<HeldCreate>, StorageUnavailable>
  /** The record one replace of the import put aside, whether or not it was put back since. A copy never changes. */
  readonly putAside: (replace: HeldKey & ReplaceOf) => Effect.Effect<O.Option<string>, StorageUnavailable>
}

/**
 * What an import's confirms wrote that a take-back can still reach, as `ItemRows` stored it.
 *
 * **Details**
 *
 * The rows are read as the last write of `ItemRows` left them, so a reader that must see an item's last event waits
 * for the projection first (`ItemRows.caughtUp`).
 *
 * @category services
 */
export class HeldItems extends Context.Service<HeldItems, HeldItemsShape>()($I.id("HeldItems")) {}
