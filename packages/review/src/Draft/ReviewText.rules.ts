/**
 * The review's text rules trim comparisons, fold facet keys, and change the case of words. On a decode failure,
 * each rule returns the original text.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "../internal/identity.ts"
const Comparison = S.Trim.pipe($I.annotate("Comparison", { description: "A spelling without surrounding spaces" }))
const Word = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toLowerCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Word", { description: "Lowercase presentation words" })
)
const Capital = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Capital", { description: "Uppercase comparison words" })
)
const Facet = S.Trim.pipe(
  S.decodeTo(Word),
  $I.annotate("Facet", { description: "A trimmed case-insensitive facet key" })
)
const comparison = S.decodeResult(Comparison)
const word = S.decodeResult(Word)
const capital = S.decodeResult(Capital)
const facet = S.decodeResult(Facet)

/**
 * These schemas transform every typed string; the failure case retains its input without inventing text.
 *
 * @category constants
 */
export const ReviewText = {
  comparison: (value: string): string =>
    Result.match(comparison(value), { onFailure: () => value, onSuccess: identity }),
  word: (value: string): string => Result.match(word(value), { onFailure: () => value, onSuccess: identity }),
  capital: (value: string): string => Result.match(capital(value), { onFailure: () => value, onSuccess: identity }),
  facet: (value: string): string => Result.match(facet(value), { onFailure: () => value, onSuccess: identity })
}
