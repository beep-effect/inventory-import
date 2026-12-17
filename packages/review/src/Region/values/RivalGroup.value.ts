/**
 * The rows that cannot all be imported because they share one key, held once for every row that names them. The one
 * thing a reader must not break: a row's rivals are the group's ids without its own, so a group is never copied per
 * row and never walked once per row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The rows that cannot all be imported because they share one key
 *
 * **When to use**
 *
 * Give one group to every problem whose row shares the key: each row reads its rivals as the group without itself.
 *
 * **Details**
 *
 * The group is held once and named by every problem of the group. A class, so a problem that names a group is checked
 * by what the group is and not by walking its ids: a key on thousands of rows costs one list of thousands, made once.
 *
 * **Gotchas**
 *
 * `otherThan` walks the whole group. Code that needs every row's rivals works a group out once instead.
 *
 * @see {@link RivalGroup.Encoded} for the ids a caller supplies, in the group's order.
 * @category models
 */
export class RivalGroup extends S.Class<RivalGroup, { readonly brand: unique symbol }>($I.id("RivalGroup"))(
  {
    ids: S.Array(RowKey)
      .check(S.isMinLength(1))
      .pipe(
        S.annotateKey({
          description:
            "The ids of the rows of the group, in file order. Never empty: a problem with no rival would make the " +
            "row Ready without a word (Benjamin, 2026-12-01)."
        })
      )
  },
  { description: "The rows that cannot all be imported because they share one key" }
) {
  /** The rivals of one row: the group's ids without its own, in the group's order. */
  otherThan(rowId: string): ReadonlyArray<RowKey> {
    return A.filter(this.ids, (id) => id !== rowId)
  }

  /** The first rival of one row, read from the first two ids at most. */
  firstOtherThan(rowId: string): O.Option<RowKey> {
    return A.findFirst(this.ids, (id) => id !== rowId)
  }
}
export declare namespace RivalGroup {
  /**
   * `RivalGroup` as it is encoded.
   *
   * @see {@link RivalGroup} for the schema that reads this input.
   * @category models
   */
  export interface Encoded {
    readonly ids: ReadonlyArray<RowKey.Encoded>
  }
}
