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

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
const Comparison = S.Trim.pipe(
  $I.annotate("Comparison", { description: "A spelling without surrounding spaces" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)
const Word = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toLowerCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Word", { description: "Lowercase presentation words" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)
const Capital = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Capital", { description: "Uppercase comparison words" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)
const Facet = S.Trim.pipe(
  S.decodeTo(Word),
  $I.annotate("Facet", { description: "A trimmed case-insensitive facet key" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

/**
 * These schemas transform every typed string; the failure case retains its input without inventing text.
 *
 * @category constants
 */
export const ReviewText = {
  comparison: (value: string): string =>
    Result.match(Comparison.decodeResult(value), { onFailure: () => value, onSuccess: identity }),
  word: (value: string): string =>
    Result.match(Word.decodeResult(value), { onFailure: () => value, onSuccess: identity }),
  capital: (value: string): string =>
    Result.match(Capital.decodeResult(value), { onFailure: () => value, onSuccess: identity }),
  facet: (value: string): string =>
    Result.match(Facet.decodeResult(value), { onFailure: () => value, onSuccess: identity })
}
