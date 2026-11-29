/**
 * What one edit of an item by hand did, as the items' store answers it.
 *
 * @packageDocumentation
 */
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import * as S from "effect/Schema"

/**
 * What an edit did: changed the item (`Edited`), found it already as asked (`Same`: the same edit sent again, which
 * writes nothing), found someone else's change in between (`Changed`, with the item as it is now), or found none.
 */
export const EditOutcome = S.TaggedUnion({
  Edited: { item: StoredItem },
  Same: { item: StoredItem },
  Changed: { item: StoredItem },
  Missing: {}
}).annotate({
  description: "What an edit did: changed the item, found it as asked, found another change, or found none"
})
/** The decoded value of `EditOutcome`. Branch with `EditOutcome.match`. */
export type EditOutcome = typeof EditOutcome.Type
/** `EditOutcome` as it is encoded. */
export declare namespace EditOutcome {
  export type Encoded =
    | { readonly _tag: "Edited"; readonly item: StoredItem.Encoded }
    | { readonly _tag: "Same"; readonly item: StoredItem.Encoded }
    | { readonly _tag: "Changed"; readonly item: StoredItem.Encoded }
    | { readonly _tag: "Missing" }
}
