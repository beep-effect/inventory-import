/**
 * What one edit of an item by hand did, as the items' store answers it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"

/**
 * What an edit did: changed the item (`Edited`), found it already as asked (`Same`: the same edit sent again, which
 * writes nothing), found someone else's change in between (`Changed`, with the item as it is now), or found none.
 */
export const EditOutcome = S.TaggedUnion({
  Edited: { item: StoredItem },
  Same: { item: StoredItem },
  Changed: { item: StoredItem },
  Missing: {}
}).pipe($I.annotate("EditOutcome", {
  description: "What an edit did: changed the item, found it as asked, found another change, or found none"
}))
/** The decoded value of `EditOutcome`. Branch with `EditOutcome.match`. */
export type EditOutcome = typeof EditOutcome.Type
/** `EditOutcome` on the wire, and each of its cases. */
export declare namespace EditOutcome {
  export type Edited = Extract<EditOutcome, { readonly _tag: "Edited" }>
  export namespace Edited {
    export interface Encoded {
      readonly _tag: "Edited"
      readonly item: StoredItem.Encoded
    }
  }
  export type Same = Extract<EditOutcome, { readonly _tag: "Same" }>
  export namespace Same {
    export interface Encoded {
      readonly _tag: "Same"
      readonly item: StoredItem.Encoded
    }
  }
  export type Changed = Extract<EditOutcome, { readonly _tag: "Changed" }>
  export namespace Changed {
    export interface Encoded {
      readonly _tag: "Changed"
      readonly item: StoredItem.Encoded
    }
  }
  export type Missing = Extract<EditOutcome, { readonly _tag: "Missing" }>
  export namespace Missing {
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  export type Encoded = Edited.Encoded | Same.Encoded | Changed.Encoded | Missing.Encoded
}
