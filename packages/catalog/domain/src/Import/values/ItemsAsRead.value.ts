/**
 * What a judgement of the decisions across a re-match read beyond the draft: the stored items under its SKU
 * keys, the rows an earlier confirm created, and the import's suggestions.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

/** One stored item the review compared with, at the revision it read. */
export class ItemAsRead extends S.Opaque<ItemAsRead, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The stored item's id" }),
    revision: S.Int.annotateKey({ description: "The item's revision when the review read it" })
  }).annotate({
    identifier: "ItemAsRead",
    description: "One stored item the review compared with, at the revision it read"
  })
) {}
/** `ItemAsRead` on the wire. */
export declare namespace ItemAsRead {
  export interface Encoded {
    readonly id: string
    readonly revision: number
  }
}

/** One row of the file an earlier confirm of this import created an item from, as the review read it. */
export class CreatedAsRead extends S.Opaque<CreatedAsRead, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: S.Int.annotateKey({
      description: "The file's row an earlier confirm of this import created an item from"
    }),
    part: S.Int.annotateKey({ description: "Which of the row's items it is, 0 when the row is one item" })
  }).annotate({
    identifier: "CreatedAsRead",
    description: "One row of the file an earlier confirm of this import created an item from, as the review read it"
  })
) {}
/** `CreatedAsRead` on the wire. */
export declare namespace CreatedAsRead {
  export interface Encoded {
    readonly rowNumber: number
    readonly part: number
  }
}

class SkippedComparison extends S.Opaque<SkippedComparison, { readonly brand: unique symbol }>()(
  S.Struct({
    asked: S.Literal(false),
    keys: S.Tuple([]),
    items: S.Tuple([]),
    created: S.Tuple([]),
    suggestions: S.Tuple([])
  }).annotate({
    identifier: "SkippedComparison",
    description: "A judgement that read nothing, with empty lists for the store's write format"
  })
) {}

class PerformedComparison extends S.Opaque<PerformedComparison, { readonly brand: unique symbol }>()(
  S.Struct({
    asked: S.Literal(true),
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
  }).annotate({
    identifier: "PerformedComparison",
    description: "The read set a judgement used to compare against stored items"
  })
) {}

type SkippedInput = Parameters<typeof SkippedComparison.make>[0]
type PerformedInput = Parameters<typeof PerformedComparison.make>[0]

// Keep the constructor's result in the case it was given, including when a host reuses a performed read.
const makeComparison: {
  (input: PerformedInput, options?: S.MakeOptions): PerformedComparison
  (input: SkippedInput, options?: S.MakeOptions): SkippedComparison
  (input: SkippedInput | PerformedInput, options?: S.MakeOptions): ItemsAsRead
  (options: S.MakeOptions): (input: SkippedInput | PerformedInput) => ItemsAsRead
} = dual(
  (args) => P.hasProperty(args[0], "asked"),
  (input: SkippedInput | PerformedInput, options?: S.MakeOptions): ItemsAsRead =>
    input.asked ? PerformedComparison.make(input, options) : SkippedComparison.make(input, options)
)

/**
 * What a judgement read from the file's review for a match, save or confirm. The store checks a performed
 * comparison against current stock, earlier confirms and suggestions before writing the judgement.
 */
export const ItemsAsRead: { readonly make: typeof makeComparison } & S.Union<
  readonly [typeof SkippedComparison, typeof PerformedComparison]
> = S.Union([SkippedComparison, PerformedComparison])
  .annotate({
    identifier: "ItemsAsRead",
    description: "Whether the review was asked, and the read set its judgement depends on"
  })
  .pipe(withStatics(() => ({ make: makeComparison })))
/** A skipped or performed comparison. */
export type ItemsAsRead = typeof ItemsAsRead.Type
/** `ItemsAsRead` on the wire. */
export declare namespace ItemsAsRead {
  interface Skipped {
    readonly asked: false
    readonly keys: readonly []
    readonly items: readonly []
    readonly created: readonly []
    readonly suggestions: readonly []
  }

  interface Performed {
    readonly asked: true
    readonly keys: ReadonlyArray<string>
    readonly items: ReadonlyArray<ItemAsRead.Encoded>
    readonly created: ReadonlyArray<CreatedAsRead.Encoded>
    readonly suggestions: ReadonlyArray<string>
  }

  export type Encoded = Skipped | Performed
}

/** A judgement that did not ask the file's review: it read nothing, so nothing can overtake it. */
export const noItemsRead: ItemsAsRead = SkippedComparison.make({
  asked: false,
  keys: [],
  items: [],
  created: [],
  suggestions: []
})
