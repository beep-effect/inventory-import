/**
 * What a judgement of the decisions across a re-match read beyond the draft: the stored items under its SKU
 * keys, the rows an earlier confirm created, and the import's suggestions.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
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

/**
 * Everything a question to the file's review was answered from, beyond the draft itself (a match's, a save's or a
 * confirm's judgement of a Replace or Keep-stored across a re-match): every SKU key it looked up and the items it found
 * under them, each at its revision; the rows an earlier confirm of the import created; and the import's suggestions.
 * None of them moves the draft's revision (an item is edited on the Items page or stocked by another import, a
 * take-back marks created rows, a request for suggestions stores some), so both stores write the match, the save and
 * the confirm only while all of them are still exactly these: a change in between makes the judgement be worked out
 * again, never written with take-backs judged against something that is no longer there. Not `asked`: the review was
 * not asked, nothing was read, and nothing is checked.
 */
export class ItemsAsRead extends S.Opaque<ItemsAsRead, { readonly brand: unique symbol }>()(
  S.Struct({
    asked: S.Boolean.annotateKey({
      description: "Whether the file's review was asked; when not, nothing was read and the write checks nothing"
    }),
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
    identifier: "ItemsAsRead",
    description:
      "The stored items, created rows and suggestions a judgement of the decisions across a re-match was worked out from"
  })
) {}
/** `ItemsAsRead` on the wire. */
export declare namespace ItemsAsRead {
  export interface Encoded {
    readonly asked: boolean
    readonly keys: ReadonlyArray<string>
    readonly items: ReadonlyArray<ItemAsRead.Encoded>
    readonly created: ReadonlyArray<CreatedAsRead.Encoded>
    readonly suggestions: ReadonlyArray<string>
  }
}

/** `ItemsAsRead` as it is encoded. */
export declare namespace ItemsAsRead {
  export interface Encoded {
    readonly asked: boolean
    readonly keys: ReadonlyArray<string>
    readonly items: ReadonlyArray<{ readonly id: string; readonly revision: number }>
    readonly created: ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
    readonly suggestions: ReadonlyArray<string>
  }
}

/** A judgement that did not ask the file's review: it read nothing, so nothing can overtake it. */
export const noItemsRead: ItemsAsRead = ItemsAsRead.make({
  asked: false,
  keys: [],
  items: [],
  created: [],
  suggestions: []
})
