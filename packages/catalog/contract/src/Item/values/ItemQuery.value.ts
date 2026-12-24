/**
 * Which page of the items, in what order, narrowed how. The one thing not to break: it is the data table kit's own
 * query, so what the table holds is what the server reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ItemFilter } from "./ItemFilter.value.ts"
import { ItemSearchText } from "./ItemSearchText.value.ts"
import { ItemSort } from "./ItemSort.value.ts"

/**
 * Which page of the items, in what order, narrowed how
 *
 * @see {@link ItemQuery.Encoded} for fields such as `page` and `perPage`
 * @category models
 */
export class ItemQuery extends S.Opaque<ItemQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    page: S.Int.check(S.isBetween({ minimum: 1, maximum: 100000 })).annotateKey({
      description: "Counted from 1"
    }),
    perPage: S.Int.check(S.isBetween({ minimum: 1, maximum: 50 })),
    sorting: S.Array(ItemSort).check(S.isMaxLength(5)).annotate({
      description: "First entry first. Empty means by SKU, as the full list is, or best match first while searching"
    }),
    filters: S.Array(ItemFilter).check(S.isMaxLength(20)),
    // literal-case: tablecn logical operator used in the Items URL
    joinOperator: S.Literals(["and", "or"]).annotateKey({
      description: "Whether a row must pass every filter or any one of them"
    }),
    search: ItemSearchText.annotateKey({
      description:
        "Words every item shown must hold in its name, SKU or description, in any order, whatever the filters' join. With no order chosen, the best matches come first"
    })
  }).pipe($I.annotate("ItemQuery", { description: "Which page of the items, in what order, narrowed how" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
export declare namespace ItemQuery {
  /**
   * `ItemQuery` on the wire.
   *
   * @see {@link ItemQuery} for the schema that checks fields such as `page` and `perPage`
   * @category models
   */
  export interface Encoded {
    readonly page: number
    readonly perPage: number
    readonly sorting: ReadonlyArray<ItemSort.Encoded>
    readonly filters: ReadonlyArray<ItemFilter.Encoded>
    readonly joinOperator: "and" | "or"
    readonly search: string
  }
}
