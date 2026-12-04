/**
 * One value a confirm changed from the file, as `ImportBatches` writes it once the row's item is written. The one thing
 * not to break: it is written only for a row the confirm wrote.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"

const rowNumber = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The row of the file" }))
const part = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  S.annotateKey({ description: "Which of its row's items it is: 0 when the row is one item" })
)

/**
 * One value a confirm wrote that differs from the file
 *
 * **Details**
 *
 * One value a confirm wrote that differs from its file: today's `importChange` row.
 *
 * @category models
 */
export class BatchChange extends S.Opaque<BatchChange, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportKey.pipe(S.annotateKey({ description: "The import the row is of" })),
    batch: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The confirm that wrote the value" })),
    rowNumber,
    part,
    sku: S.String.pipe(S.annotateKey({ description: "The row's SKU as the review read it" })),
    change: Change.pipe(S.annotateKey({ description: "The field, what the file said and what was written" })),
    decidedByName: S.Option(S.String).pipe(
      S.annotateKey({ description: "Who accepted or typed it; none when a rule applied it" })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the items were written" }))
  }).pipe($I.annotate("BatchChange", { description: "One value a confirm wrote that differs from the file" }))
) {}
export declare namespace BatchChange {
  /**
   * The `BatchChange` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly importId: string
    readonly batch: string
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly change: Change.Encoded
    readonly decidedByName: O.Option<string>
    readonly at: DateTime.Utc
  }
}
