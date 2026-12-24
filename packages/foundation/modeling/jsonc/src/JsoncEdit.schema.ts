/**
 * The non-mutating text-edit vocabulary shared by the formatter and modifier:
 * `JsoncEdit`, `JsoncRange` and `JsoncFormattingOptions`.
 *
 * **Details**
 *
 * Edits describe replacements as `offset`/`length`/`content`; applying them in
 * reverse-offset order is byte-minimal and preserves comments and whitespace,
 * the core value proposition over a parse-and-stringify round trip.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import { $I } from "./internal/identity.ts"

/**
 * A character span inside a JSONC document.
 *
 * **When to use**
 *
 * Use with `JsoncFormatter.format` to restrict formatting to a region.
 *
 * **Details**
 *
 * A range within a JSONC document, expressed as a zero-based character `offset` and a `length` in UTF-16 code
 * units.
 *
 * **Example** (Describe the first four characters)
 *
 * ```ts
 * import { JsoncRange } from "@beep/jsonc/JsoncEdit"
 *
 * const range = JsoncRange.make({ offset: 0, length: 4 })
 *
 * range.offset + range.length // => 4
 * ```
 *
 * @see {@link JsoncRange.Encoded} for the `offset` and `length` fields
 * @category models
 */
export class JsoncRange extends S.Opaque<JsoncRange, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite,
    length: S.Finite
  }).pipe(
    $I.annotate("JsoncRange", {
      description: "A character span inside a JSONC document."
    })
  )
) {}
export declare namespace JsoncRange {
  /**
   * `JsoncRange` as it is encoded.
   *
   * @see {@link JsoncRange} for the schema that checks the `offset` and `length` fields
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly length: number
  }
}

/**
 * Indentation, line-ending and line-preservation settings for JSONC formatting.
 *
 * **Details**
 *
 * Options controlling JSONC formatting. Every field has a schema default, so `JsoncFormattingOptions.make({})` is
 * the canonical style.
 *
 * - `tabSize`: indent width in columns when `insertSpaces` is `true`. Defaults
 *   to `2`. Any finite number is accepted: a fractional width is truncated
 *   toward zero, and a negative one indents by nothing.
 * - `insertSpaces`: indent with spaces when `true`, one tab when `false`.
 *   Defaults to `true`.
 * - `eol`: the line ending inserted between formatted tokens. Defaults to
 *   `"\n"`.
 * - `insertFinalNewline`: append `eol` at the end of the document when it does
 *   not already end with one. Defaults to `false`.
 * - `keepLines`: preserve existing line breaks between tokens instead of
 *   collapsing each gap to one `eol`. Defaults to `false`.
 *
 * **Example** (Format with tabs)
 *
 * ```ts
 * import { JsoncFormattingOptions } from "@beep/jsonc/JsoncEdit"
 * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
 *
 * const options = JsoncFormattingOptions.make({ insertSpaces: false })
 *
 * options.tabSize // => 2
 * JsoncFormatter.formatToString('{"a":1}', undefined, options) // => '{\n\t"a": 1\n}'
 * ```
 *
 * @see {@link JsoncFormattingOptions.Encoded} for fields such as `tabSize` and `insertSpaces`
 * @category models
 */
export class JsoncFormattingOptions extends S.Opaque<JsoncFormattingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    tabSize: S.Finite.pipe(S.withConstructorDefault(Effect.succeed(2)), S.withDecodingDefaultKey(Effect.succeed(2))),
    insertSpaces: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultKey(Effect.succeed(true))
    ),
    eol: S.String.pipe(S.withConstructorDefault(Effect.succeed("\n")), S.withDecodingDefaultKey(Effect.succeed("\n"))),
    insertFinalNewline: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    keepLines: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("JsoncFormattingOptions", {
      description: "Indentation, line-ending and line-preservation settings for JSONC formatting."
    })
  )
) {}
export declare namespace JsoncFormattingOptions {
  /**
   * `JsoncFormattingOptions` as it is encoded.
   *
   * @see {@link JsoncFormattingOptions} for the schema that checks fields such as `tabSize` and `insertSpaces`
   * @category models
   */
  export interface Encoded {
    readonly tabSize?: number
    readonly insertSpaces?: boolean
    readonly eol?: string
    readonly insertFinalNewline?: boolean
    readonly keepLines?: boolean
  }
}

/**
 * Formatting options as a call site writes them, every field optional.
 *
 * **Details**
 *
 * The encoded side of {@link JsoncFormattingOptions}, so a plain literal such
 * as `{ insertSpaces: false }` is accepted alongside a constructed instance.
 *
 * **Example** (Normalize a literal into the canonical class)
 *
 * ```ts
 * import { JsoncFormattingOptions, JsoncFormattingOptionsLike } from "@beep/jsonc/JsoncEdit"
 * import * as S from "effect/Schema"
 *
 * const like: JsoncFormattingOptionsLike = { eol: "\r\n" }
 *
 * S.is(JsoncFormattingOptionsLike)(like) // => true
 * JsoncFormattingOptions.make(like).tabSize // => 2
 * ```
 *
 * @see {@link JsoncFormattingOptionsLike.Encoded} for input fields such as `tabSize` and `insertSpaces`
 * @see {@link JsoncFormattingOptions} for the schema that applies formatting defaults
 * @category models
 */
export const JsoncFormattingOptionsLike = S.toEncoded(JsoncFormattingOptions).pipe(
  $I.annotate("JsoncFormattingOptionsLike", {
    description: "Formatting options as a call site writes them, every field optional."
  })
)

export type JsoncFormattingOptionsLike = typeof JsoncFormattingOptionsLike.Type
export declare namespace JsoncFormattingOptionsLike {
  /**
   * `JsoncFormattingOptionsLike` as it is encoded.
   *
   * @see {@link JsoncFormattingOptionsLike} for the schema that accepts settings such as `tabSize` and `insertSpaces`
   * @category models
   */
  export type Encoded = {
    readonly tabSize?: number
    readonly insertSpaces?: boolean
    readonly eol?: string
    readonly insertFinalNewline?: boolean
    readonly keepLines?: boolean
  }
}

/**
 * Two edits passed to JsoncEdit.applyAll overlap.
 *
 * **Details**
 *
 * Raised by {@link JsoncEdit.applyAllResult} when two edits overlap.
 *
 * Overlapping edits are a programmer error: neither `JsoncFormatter` nor
 * `JsoncModifier` ever produces them. `lower` and `upper` carry the offsets of
 * the two conflicting edits.
 *
 * **Example** (Read the conflicting offsets)
 *
 * ```ts
 * import { JsoncEditOverlapError } from "@beep/jsonc/JsoncEdit"
 *
 * const error = JsoncEditOverlapError.make({ lower: 0, upper: 2 })
 *
 * error.message // => "JsoncEdit.applyAll received overlapping edits at offsets 0 and 2"
 * ```
 *
 * @see {@link JsoncEditOverlapError.Encoded} for fields such as `_tag` and `lower`
 * @category errors
 */
export class JsoncEditOverlapError extends S.TaggedError<JsoncEditOverlapError, { readonly brand: unique symbol }>(
  $I.id("JsoncEditOverlapError")
)(
  "JsoncEditOverlapError",
  {
    lower: S.Finite,
    upper: S.Finite
  },
  {
    description: "Two edits passed to JsoncEdit.applyAll overlap."
  }
) {
  /**
   * Name both conflicting offsets.
   *
   * **Example** (Read the rendered message)
   *
   * ```ts
   * import { JsoncEditOverlapError } from "@beep/jsonc/JsoncEdit"
   * import * as Str from "effect/String"
   *
   * Str.endsWith("offsets 0 and 2")(JsoncEditOverlapError.make({ lower: 0, upper: 2 }).message) // => true
   * ```
   */
  override get message(): string {
    return `JsoncEdit.applyAll received overlapping edits at offsets ${this.lower} and ${this.upper}`
  }

  static readonly decodeResult = S.decodeResult(this)
  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
  static readonly encodeResult = S.encodeResult(this)
}
export declare namespace JsoncEditOverlapError {
  /**
   * `JsoncEditOverlapError` as it is encoded.
   *
   * @see {@link JsoncEditOverlapError} for the schema that checks fields such as `_tag` and `lower`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JsoncEditOverlapError"
    readonly lower: number
    readonly upper: number
  }
}

const byOffsetThenLengthDescendingLikeJsoncParserApplyEdits = Order.flip(
  Order.combine(
    Order.mapInput(Order.Number, (edit: JsoncEdit) => edit.offset),
    Order.mapInput(Order.Number, (edit: JsoncEdit) => edit.length)
  )
)

/**
 * A replacement of one character span with new content.
 *
 * **Details**
 *
 * A non-mutating text edit: replace the span `[offset, offset + length)` with `content`. Set `length` to `0` to
 * insert and `content` to `""` to delete.
 *
 * **Example** (Apply a single replacement)
 *
 * ```ts
 * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
 *
 * const edit = JsoncEdit.make({ offset: 7, length: 1, content: "2" })
 *
 * JsoncEdit.applyAll('{ "a": 1 }', [edit]) // => '{ "a": 2 }'
 * ```
 *
 * @see {@link JsoncEdit.Encoded} for fields such as `offset` and `length`
 * @category models
 */
export class JsoncEdit extends S.Opaque<JsoncEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite,
    length: S.Finite,
    content: S.String
  }).pipe(
    $I.annotate("JsoncEdit", {
      description: "A replacement of one character span with new content."
    })
  )
) {
  /**
   * Apply `edits` to `text`, producing a new string, or fail when two edits
   * overlap.
   *
   * **Details**
   *
   * Edits are applied in reverse-offset order so earlier offsets stay valid;
   * the input array is not mutated. Touching edits (one ending exactly where
   * the next begins) are fine, and at one offset the longer edit applies first,
   * so an insertion there lands before the replacement that starts there.
   *
   * **Example** (Receive an overlap as a value)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
   *
   * const first = JsoncEdit.make({ offset: 0, length: 4, content: "x" })
   * const second = JsoncEdit.make({ offset: 2, length: 3, content: "y" })
   *
   * Result.isFailure(JsoncEdit.applyAllResult("abcdef", [first, second])) // => true
   * Result.getOrThrow(JsoncEdit.applyAllResult("abcdef", [first])) // => "xef"
   * ```
   */
  static readonly applyAllResult: {
    /**
     * Data-first: the text, then the edits.
     *
     * **Example** (Apply edits)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
     *
     * Result.getOrThrow(JsoncEdit.applyAllResult("abc", [JsoncEdit.make({ offset: 1, length: 1, content: "X" })])) // => "aXc"
     * ```
     */
    (text: string, edits: ReadonlyArray<JsoncEdit>): Result.Result<string, JsoncEditOverlapError>
    /**
     * Data-last: the edits first, for a pipe.
     *
     * **Example** (Apply edits in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
     *
     * Result.getOrThrow(pipe("abc", JsoncEdit.applyAllResult([JsoncEdit.make({ offset: 0, length: 0, content: "_" })]))) // => "_abc"
     * ```
     */
    (edits: ReadonlyArray<JsoncEdit>): (text: string) => Result.Result<string, JsoncEditOverlapError>
  } = dual(2, (text: string, edits: ReadonlyArray<JsoncEdit>): Result.Result<string, JsoncEditOverlapError> => {
    const sorted = A.sort(edits, byOffsetThenLengthDescendingLikeJsoncParserApplyEdits)
    const overlap = A.findFirst(
      A.zip(sorted, A.drop(sorted, 1)),
      ([upper, lower]) => lower.offset + lower.length > upper.offset
    )
    return O.match(overlap, {
      onNone: () =>
        Result.succeed(
          A.reduce(
            sorted,
            text,
            (result, edit) =>
              Str.substring(0, edit.offset)(result) + edit.content + Str.substring(edit.offset + edit.length)(result)
          )
        ),
      onSome: ([upper, lower]) => Result.fail(JsoncEditOverlapError.make({ lower: lower.offset, upper: upper.offset }))
    })
  })

  /**
   * Apply `edits` to `text`, producing a new string.
   *
   * **Gotchas**
   *
   * Overlapping edits throw a {@link JsoncEditOverlapError}: they are a
   * programmer error that the formatter and modifier never produce. Use
   * {@link JsoncEdit.applyAllResult} to receive it as a value.
   *
   * **Example** (Apply edits in any order)
   *
   * ```ts
   * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
   *
   * const edits = [
   *   JsoncEdit.make({ offset: 0, length: 1, content: "X" }),
   *   JsoncEdit.make({ offset: 4, length: 2, content: "YZ" }),
   *   JsoncEdit.make({ offset: 2, length: 0, content: "-" }),
   * ]
   *
   * JsoncEdit.applyAll("abcdef", edits) // => "Xb-cdYZ"
   * ```
   */
  static readonly applyAll: {
    /**
     * Data-first: the text, then the edits.
     *
     * **Example** (Apply edits)
     *
     * ```ts
     * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
     *
     * JsoncEdit.applyAll("abc", [JsoncEdit.make({ offset: 2, length: 1, content: "Z" })]) // => "abZ"
     * ```
     */
    (text: string, edits: ReadonlyArray<JsoncEdit>): string
    /**
     * Data-last: the edits first, for a pipe.
     *
     * **Example** (Apply edits in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { JsoncEdit } from "@beep/jsonc/JsoncEdit"
     *
     * pipe("abc", JsoncEdit.applyAll([JsoncEdit.make({ offset: 3, length: 0, content: "!" })])) // => "abc!"
     * ```
     */
    (edits: ReadonlyArray<JsoncEdit>): (text: string) => string
  } = dual(2, (text: string, edits: ReadonlyArray<JsoncEdit>): string =>
    Result.match(JsoncEdit.applyAllResult(text, edits), { onFailure: defect, onSuccess: identity })
  )
}
export declare namespace JsoncEdit {
  /**
   * `JsoncEdit` as it is encoded.
   *
   * @see {@link JsoncEdit} for the schema that checks fields such as `offset` and `length`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly length: number
    readonly content: string
  }
}
