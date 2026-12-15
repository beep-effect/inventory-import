/**
 * A half-open evidence range measured in lines or Unicode code points.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"

/**
 * A half-open evidence range measured in lines or Unicode code points.
 *
 * @category models
 */
export class Span extends S.Opaque<Span, { readonly brand: unique symbol }>()(
  S.Struct({
    unit: S.Literals(["Line", "CodePoint"]).annotateKey({ description: "How offsets are counted." }),
    start: S.Natural.annotateKey({ description: "First included offset." }),
    end: S.Natural.annotateKey({ description: "First excluded offset." })
  })
    .check(S.makeFilter(({ start, end }) => end > start, { expected: "a span ending after its start" }))
    .pipe($I.annotate("Span", { description: "A half-open evidence range measured in lines or Unicode code points." }))
) {
  /** Count positions in the same units as the evidence reader.
   * @category utilities
   */
  static readonly lengthOf: {
    /**
     * Count the lines or Unicode code points in the supplied text.
     *
     * @category utilities
     */
    (text: string, unit: Span["unit"]): number
    /**
     * Choose the unit once for a series of evidence excerpts.
     *
     * @category utilities
     */
    (unit: Span["unit"]): (text: string) => number
  } = dual(2, (text: string, unit: Span["unit"]): number =>
    unit === "CodePoint" ? Iterable.size(text) : Iterable.size(Str.linesIterator(text))
  )
}
export declare namespace Span {
  /**
   * The encoded form of Span.
   *
   * @category models
   */
  export interface Encoded {
    readonly unit: "Line" | "CodePoint"
    readonly start: number
    readonly end: number
  }
}
