/**
 * What taking an import back would do now, as the query `TakeBackPreview` answers it: today's `TakeBackState` field for
 * field, with its descriptions, minus `confirms`, and the two counts the take-back's command carries. The one thing
 * not to break: an item someone changed is kept, and named, and the two counts split `changedCount`, never add to it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"

import { $I } from "../../internal/identity.ts"
import type { TakeBackCounts } from "./TakeBackCounts.value.ts"

/**
 * What taking the import back would do now, over every confirm still in force
 *
 * **Details**
 *
 * What a take-back of every confirm still in force would do now.
 *
 * `removable`, `restorable`, `changed`, `changedCount`, `kept` and `keptCount` are {@link TakeBackState}'s own fields, read
 * from it so their descriptions are its. `confirms` is left out: the model takes back everything in force, and whether
 * anything is left to take back is the import's own standing count (`ImportStatus`). `changedCreatedCount` and
 * `changedReplacedCount` are what the take-back's handler sends as `TakeBackImport`'s `kept` and `keptReplaced`,
 * renamed here because `kept` is already the list of items an earlier take-back kept.
 *
 * **Gotchas**
 *
 * The two counts are counted apart, an item a confirm created and one it replaced each once; `changedCount` counts the
 * items named in either list once. They differ only for one item that confirms of the same import both created and
 * replaced; the review counts a row an earlier confirm created as already there, so a test that sees them differ has
 * found such an item.
 *
 * @see {@link TakeBackPreviewRead.Encoded} for fields such as `removable` and `restorable`
 * @category models
 */
export class TakeBackPreviewRead extends S.Opaque<TakeBackPreviewRead, { readonly brand: unique symbol }>()(
  S.Struct({
    removable: TakeBackState.fields.removable,
    restorable: TakeBackState.fields.restorable,
    changed: TakeBackState.fields.changed,
    changedCount: TakeBackState.fields.changedCount,
    kept: TakeBackState.fields.kept,
    keptCount: TakeBackState.fields.keptCount,
    changedCreatedCount: S.Natural.annotateKey({
      description: "Of `changedCount`, the items those confirms created: the take-back's `kept`"
    }),
    changedReplacedCount: S.Natural.annotateKey({
      description: "Of `changedCount`, the stored items those confirms replaced: the take-back's `keptReplaced`"
    })
  }).pipe(
    $I.annotate("TakeBackPreviewRead", {
      description: "What taking the import back would do now, over every confirm still in force"
    })
  )
) {
  /**
   * The preview from what a take-back would do now and the two counts of the changed items, read at one moment.
   *
   * **Example** (Name the separate counts for changed creates and replaces)
   *
   * ```ts
   * import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
   * import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
   * import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
   *
   * const state = TakeBackState.make({
   *   confirms: [], removable: 0, restorable: 0, changed: [], changedCount: 3, kept: [], keptCount: 0
   * })
   * const counts = TakeBackCounts.make({ kept: 2, keptReplaced: 1 })
   * const preview = TakeBackPreviewRead.fromState({ state, counts })
   *
   * preview.changedCreatedCount // => 2
   * preview.changedReplacedCount // => 1
   * ```
   */
  static readonly fromState = (read: {
    readonly state: TakeBackState
    readonly counts: TakeBackCounts
  }): TakeBackPreviewRead =>
    TakeBackPreviewRead.make({
      removable: read.state.removable,
      restorable: read.state.restorable,
      changed: read.state.changed,
      changedCount: read.state.changedCount,
      kept: read.state.kept,
      keptCount: read.state.keptCount,
      changedCreatedCount: read.counts.kept,
      changedReplacedCount: read.counts.keptReplaced
    })
}
export declare namespace TakeBackPreviewRead {
  /**
   * The `TakeBackPreviewRead` shape as it is encoded.
   *
   * @see {@link TakeBackPreviewRead} for the schema that checks fields such as `removable` and `restorable`
   * @category models
   */
  export interface Encoded {
    readonly removable: number
    readonly restorable: number
    readonly changed: ReadonlyArray<ChangedItem.Encoded>
    readonly changedCount: number
    readonly kept: ReadonlyArray<ChangedItem.Encoded>
    readonly keptCount: number
    readonly changedCreatedCount: number
    readonly changedReplacedCount: number
  }
}
