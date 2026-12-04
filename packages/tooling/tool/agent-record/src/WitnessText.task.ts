/**
 * Decode the text evidence used by the Witness parsers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const decodeJson = S.decodeUnknownResult(S.fromJsonString(S.Unknown))

/**
 * Read captured bytes as UTF-8, rejecting malformed text.
 *
 * @category converting
 */
export const decodeEvidenceText = (bytes: O.Option<Uint8Array>): O.Option<string> =>
  O.flatMap(bytes, (data) => O.getSuccess(Result.try(() => new TextDecoder("utf-8", { fatal: true }).decode(data))))

/**
 * Check whether the text fails to decode as one JSON document.
 *
 * @category predicates
 */
export const isInvalidJson = (text: string): boolean => Result.isFailure(decodeJson(text))

/**
 * Count nonblank lines that fail to decode as JSON documents.
 *
 * @category getters
 */
export const countInvalidJsonLines = (text: string): number =>
  A.filter(Str.split(text, "\n"), (line) => Str.isNonEmpty(Str.trim(line)) && isInvalidJson(line)).length
