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
import { SpanUnit } from "./SpanUnit.value.ts"

/**
 * A half-open evidence range measured in lines or Unicode code points.
 *
 * @see {@link Span.Encoded} for the unit and two offsets.
 * @category models
 */
export class Span extends S.Opaque<Span, { readonly brand: unique symbol }>()(
  S.Struct({
    unit: SpanUnit.annotateKey({ description: "How offsets are counted." }),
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
     * Data-first. Count lines or Unicode code points in a single excerpt.
     *
     * **Example** (Count an emoji as one code point)
     *
     * ```ts
     * import { Span } from "@inventory/knowledge-contract/values/Span.value"
     *
     * Span.lengthOf("A😀B", "CodePoint")
     * // => 3
     * ```
     */
    (text: string, unit: Span["unit"]): number
    /**
     * Data-last. Choose the unit once for a series of evidence excerpts.
     *
     * **Example** (Count lines in two excerpts)
     *
     * ```ts
     * import { Span } from "@inventory/knowledge-contract/values/Span.value"
     *
     * const countLines = Span.lengthOf("Line")
     * countLines("one\ntwo")
     * // => 2
     * countLines("three")
     * // => 1
     * ```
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
   * @see {@link Span} for checking that the exclusive end follows the start.
   * @category models
   */
  export interface Encoded {
    readonly unit: SpanUnit.Encoded
    readonly start: number
    readonly end: number
  }
}
