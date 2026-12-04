/**
 * What one edit of an item by hand did, as the items' store answers it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"

/**
 * What an edit did: changed the item, found it as asked, found another change, or found none
 *
 * **Details**
 *
 * What an edit did: changed the item (`Edited`), found it already as asked (`Same`: the same edit sent again, which
 * writes nothing), found someone else's change in between (`Changed`, with the item as it is now), or found none.
 *
 * @category models
 */
export const EditOutcome = S.TaggedUnion({
  Edited: { item: StoredItem },
  Same: { item: StoredItem },
  Changed: { item: StoredItem },
  Missing: {}
}).pipe(
  $I.annotate("EditOutcome", {
    description: "What an edit did: changed the item, found it as asked, found another change, or found none"
  })
)
export type EditOutcome = typeof EditOutcome.Type
export declare namespace EditOutcome {
  /**
   * The edit changed the item and was saved.
   *
   * @category models
   */
  export type Edited = Extract<EditOutcome, { readonly _tag: "Edited" }>
  /**
   * The edit changed the item and was saved.
   *
   * @category models
   */
  export namespace Edited {
    /**
     * The `Edited` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Edited"
      readonly item: StoredItem.Encoded
    }
  }
  /**
   * The edit already matches the stored item.
   *
   * @category models
   */
  export type Same = Extract<EditOutcome, { readonly _tag: "Same" }>
  /**
   * The edit already matches the stored item.
   *
   * @category models
   */
  export namespace Same {
    /**
     * The `Same` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Same"
      readonly item: StoredItem.Encoded
    }
  }
  /**
   * The stored item changed since the editor read it.
   *
   * @category models
   */
  export type Changed = Extract<EditOutcome, { readonly _tag: "Changed" }>
  /**
   * The stored item changed since the editor read it.
   *
   * @category models
   */
  export namespace Changed {
    /**
     * The `Changed` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
      readonly item: StoredItem.Encoded
    }
  }
  /**
   * The item could not be found.
   *
   * @category models
   */
  export type Missing = Extract<EditOutcome, { readonly _tag: "Missing" }>
  /**
   * The item could not be found.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  /**
   * The `EditOutcome` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = Edited.Encoded | Same.Encoded | Changed.Encoded | Missing.Encoded
}
