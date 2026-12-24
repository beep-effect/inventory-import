/**
 * What a judgement of the decisions across a re-match read beyond the draft: the stored items under its SKU
 * keys, the rows an earlier confirm created, and the import's suggestions.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

import { $I } from "../../internal/identity.ts"

/**
 * One stored item the review compared with, at the revision it read
 *
 * @see {@link ItemAsRead.Encoded} for the `id` and `revision` fields
 * @category models
 */
export class ItemAsRead extends S.Opaque<ItemAsRead, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The stored item's id" }),
    revision: S.Int.annotateKey({ description: "The item's revision when the review read it" })
  }).pipe(
    $I.annotate("ItemAsRead", {
      description: "One stored item the review compared with, at the revision it read"
    })
  )
) {}
export declare namespace ItemAsRead {
  /**
   * The `ItemAsRead` shape as it is encoded.
   *
   * @see {@link ItemAsRead} for the schema that checks the `id` and `revision` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly revision: number
  }
}

/**
 * One row of the file an earlier confirm of this import created an item from, as the review read it
 *
 * @see {@link CreatedAsRead.Encoded} for the `rowNumber` and `part` fields
 * @category models
 */
export class CreatedAsRead extends S.Opaque<CreatedAsRead, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: S.Int.annotateKey({
      description: "The file's row an earlier confirm of this import created an item from"
    }),
    part: S.Int.annotateKey({ description: "Which of the row's items it is, 0 when the row is one item" })
  }).pipe(
    $I.annotate("CreatedAsRead", {
      description: "One row of the file an earlier confirm of this import created an item from, as the review read it"
    })
  )
) {}
export declare namespace CreatedAsRead {
  /**
   * The `CreatedAsRead` shape as it is encoded.
   *
   * @see {@link CreatedAsRead} for the schema that checks the `rowNumber` and `part` fields
   * @category models
   */
  export interface Encoded {
    readonly rowNumber: number
    readonly part: number
  }
}

class SkippedComparison extends S.Opaque<SkippedComparison, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Skipped"),
    asked: S.tag(false),
    keys: S.Tuple([]),
    items: S.Tuple([]),
    created: S.Tuple([]),
    suggestions: S.Tuple([])
  }).pipe(
    $I.annotate("SkippedComparison", {
      description: "A judgement that read nothing, with empty lists for the store's write format"
    })
  )
) {}

class PerformedComparison extends S.Opaque<PerformedComparison, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Performed"),
    asked: S.tag(true),
    keys: S.Array(S.String).annotateKey({ description: "Every SKU key the review looked up, as `skuKey` makes them" }),
    items: S.Array(ItemAsRead).annotateKey({
      description: "Every item the organization had under those keys when the review read them"
    }),
    created: S.Array(CreatedAsRead).annotateKey({
      description: "Every row an earlier confirm of the import had created and still had when the review read them"
    }),
    suggestions: S.Array(SuggestionId).annotateKey({
      description: "Every suggestion stored for the import when the review read them"
    })
  }).pipe(
    $I.annotate("PerformedComparison", {
      description: "The read set a judgement used to compare against stored items"
    })
  )
) {}

/**
 * Whether the review was asked, and the read set its judgement depends on
 *
 * **Details**
 *
 * What a judgement read from the file's review for a match, save or confirm. The store checks a performed
 * comparison against current stock, earlier confirms and suggestions before writing the judgement.
 *
 * `ItemsAsRead.cases.Performed.make({ keys, items, created, suggestions })`
 *
 * **Example** (Keep the item revision a comparison read)
 *
 * ```ts
 * import { ItemAsRead, ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
 * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
 *
 * const id = ItemId.make("10000000-0000-4000-8000-000000000010")
 * const read = ItemsAsRead.cases.Performed.make({
 *   keys: ["BLT-0008"], items: [ItemAsRead.make({ id, revision: 1 })], created: [], suggestions: []
 * })
 * read.asked // => true
 * read.items[0]?.revision // => 1
 * ```
 *
 * @see {@link ItemsAsRead.Encoded} for the input alternatives `Skipped` and `Performed`
 * @category models
 */
export const ItemsAsRead = S.Union([SkippedComparison, PerformedComparison]).pipe(
  $I.annotate("ItemsAsRead", {
    description: "Whether the review was asked, and the read set its judgement depends on"
  }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type ItemsAsRead = typeof ItemsAsRead.Type
export declare namespace ItemsAsRead {
  interface Skipped {
    readonly kind: "Skipped"
    readonly asked: false
    readonly keys: readonly []
    readonly items: readonly []
    readonly created: readonly []
    readonly suggestions: readonly []
  }

  interface Performed {
    readonly kind: "Performed"
    readonly asked: true
    readonly keys: ReadonlyArray<string>
    readonly items: ReadonlyArray<ItemAsRead.Encoded>
    readonly created: ReadonlyArray<CreatedAsRead.Encoded>
    readonly suggestions: ReadonlyArray<string>
  }

  /**
   * The `ItemsAsRead` shape as it is encoded.
   *
   * @see {@link ItemsAsRead} for the schema that distinguishes the cases `Skipped` and `Performed`
   * @category models
   */
  export type Encoded = Skipped | Performed
}

/**
 * A judgement that did not ask the file's review: it read nothing, so nothing can overtake it.
 *
 * @category constants
 */
export const noItemsRead: ItemsAsRead = ItemsAsRead.cases.Skipped.make({
  keys: [],
  items: [],
  created: [],
  suggestions: []
})
