/**
 * How far the reader worker has got, as the page decodes it: rows read, and how many there are once known.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Progress decoded from the reader worker
 *
 * **Details**
 *
 * Canonical progress at worker receipt; the worker wire uses null while the total is unknown.
 *
 * @category models
 */
export class ReaderProgress extends S.Opaque<ReaderProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    rowsRead: S.Int.annotateKey({ description: "Rows read, including the heading" }),
    rowsAbout: S.OptionFromNullOr(S.Int).annotateKey({
      description: "Estimated or counted rows, unknown while opening a workbook"
    }),
    exact: S.Boolean.annotateKey({ description: "The total was counted rather than estimated" })
  }).pipe($I.annotate("ReaderProgress", { description: "Progress decoded from the reader worker" }))
) {}
export declare namespace ReaderProgress {
  export interface Encoded {
    readonly rowsRead: number
    readonly rowsAbout: number | null
    readonly exact: boolean
  }
}
