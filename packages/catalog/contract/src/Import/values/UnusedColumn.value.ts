/**
 * A file column no field reads, and how many rows hold a value in it. The one thing not to break: it is said on
 * screen, never stored.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { StagedColumn } from "../../values/StagedColumn.value.ts"

/**
 * A file column no field reads, and how many rows hold a value in it
 *
 * **Details**
 *
 * A file column no field reads, and how many rows hold a value in it: said on screen, never stored.
 *
 * @see {@link UnusedColumn.Encoded} for fields such as `index` and `letter`
 * @category models
 */
export class UnusedColumn extends S.Opaque<UnusedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedColumn.fields,
    filled: S.Int.annotateKey({ description: "How many rows of the file hold a value in this column", examples: [20] })
  }).pipe(
    $I.annotate("UnusedColumn", {
      description: "A file column no field reads, and how many rows hold a value in it"
    })
  )
) {}
export declare namespace UnusedColumn {
  /**
   * `UnusedColumn` on the wire.
   *
   * @see {@link UnusedColumn} for the schema that checks fields such as `index` and `letter`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly letter: string
    readonly label: string
    readonly filled: number
  }
}
