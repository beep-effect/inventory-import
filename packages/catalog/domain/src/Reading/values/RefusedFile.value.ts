/**
 * A file the reader refused, with the sheets of its workbook when they were known by then.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"

import { $I } from "../../internal/identity.ts"
import { SheetSummary } from "./SheetSummary.value.ts"

/**
 * Why a file was refused, and the sheets another could be chosen from
 *
 * **Details**
 *
 * `sheets` lists every sheet of a workbook, the refused one included. It is none for a CSV and for a workbook that could
 * not be opened far enough to list them.
 *
 * @see {@link RefusedFile.Encoded} for fields such as `_tag` and `problem`
 * @category models
 */
export class RefusedFile extends S.Opaque<RefusedFile, { readonly brand: unique symbol }>()(
  S.TaggedStruct("RefusedFile", {
    problem: FileProblem.annotateKey({ description: "What is wrong and what to do, said for the person" }).pipe(
      S.Opaque<FileProblem>()
    ),
    sheets: S.Array(SheetSummary)
      .annotateKey({ description: "Every sheet of the workbook, in its order, when they were known" })
      .pipe(S.OptionFromOptionalKey)
  }).pipe(
    $I.annotate("RefusedFile", {
      description: "Why a file was refused, and the sheets another could be chosen from"
    })
  )
) {
  static readonly is = S.is(this)
}
export declare namespace RefusedFile {
  /**
   * The `RefusedFile` shape as it is encoded.
   *
   * @see {@link RefusedFile} for the schema that checks fields such as `_tag` and `problem`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RefusedFile"
    readonly problem: FileProblem.Encoded
    readonly sheets?: ReadonlyArray<SheetSummary.Encoded>
  }
}
