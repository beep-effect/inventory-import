/**
 * The non-mutating text-edit vocabulary shared by the formatter and the
 * modifier: TomlEdit, TomlRange, TomlPath and TomlSegment. Edits are text
 * splices computed against the linear CST's expression spans — applying them
 * in reverse-offset order is byte-minimal and preserves comments and layout,
 * the core value proposition over parse → re-stringify round trips.
 *
 * **Details**
 *
 * `TomlEdit`, `TomlRange`, `TomlPath` and `TomlSegment` are bound by the
 * cross-package parity convention: they are structurally identical to their
 * `Jsonc*`, `Yaml*` and `Markdown*` counterparts (same field names, types and
 * semantics) so consumer code can be written once over "a document codec's
 * Edit/Range/Path".
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import { $I } from "./internal/identity.ts"

class TomlEditInvariantError extends S.TaggedError<TomlEditInvariantError, { readonly brand: unique symbol }>(
  $I.id("TomlEditInvariantError")
)(
  "TomlEditInvariantError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Explanation of the missing or overlapping edit that violates the application invariant."
      })
    )
  },
  {
    description: "A programmer defect encountered while applying TOML text edits."
  }
) {}

/**
 * A single path segment: a `string` for table keys or a `number` for array
 * and array-of-tables indices.
 *
 * @category models
 */
export type TomlSegment = string | number

/**
 * An ordered sequence of {@link TomlSegment} values describing a location
 * within a TOML document's semantic tree.
 *
 * @category models
 */
export type TomlPath = ReadonlyArray<TomlSegment>

/**
 * A range within a TOML document, expressed as a zero-based character `offset` and a `length` in UTF-16 code units. Pass to `TomlFormat.format` to restrict formatting to the expressions intersecting a region.
 *
 * **Example** (Select a formatting region)
 *
 * ```ts
 * import { TomlRange } from "@beep/toml/TomlEdit";
 *
 * const range = TomlRange.make({ offset: 4, length: 8 });
 * range.length // => 8
 * ```
 *
 * @see {@link TomlRange.Encoded} for the `offset` and `length` fields
 * @category models
 */
export class TomlRange extends S.Opaque<TomlRange, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based starting position in UTF-16 code units for selecting expressions to format"
      })
    ),
    length: S.Finite.pipe(S.annotateKey({ description: "Extent of the formatting region in UTF-16 code units" }))
  }).pipe(
    $I.annotate("TomlRange", {
      description:
        "A range within a TOML document, expressed as a zero-based character `offset` and a `length` in UTF-16 code units. Pass to `TomlFormat.format` to restrict formatting to the expressions intersecting a region."
    })
  )
) {}
export declare namespace TomlRange {
  /**
   * `TomlRange` as it is encoded.
   *
   * @see {@link TomlRange} for the schema that checks the `offset` and `length` fields
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly length: number
  }
}

/**
 * A non-mutating text edit: replace the span `[offset, offset + length)` with `content`. Set `length` to `0` to insert, `content` to `""` to delete.
 *
 * **Details**
 *
 * Structurally identical to the edit shapes of `@beep/jsonc`,
 * `@beep/yaml` and `@beep/markdown` (same field names, types and
 * semantics), so consumer code can be written once over "a document codec's
 * Edit/Range/Path".
 *
 * **Example** (Insert text without replacing source)
 *
 * ```ts
 * import { TomlEdit } from "@beep/toml/TomlEdit";
 *
 * const edit = TomlEdit.make({ offset: 0, length: 0, content: "# note\n" });
 * TomlEdit.applyAll("count = 2", [edit]) // => "# note\ncount = 2"
 * ```
 *
 * @see {@link TomlEdit.Encoded} for fields such as `offset` and `length`
 * @category models
 */
export class TomlEdit extends S.Opaque<TomlEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based starting position of the text splice in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Number of UTF-16 code units to replace, with zero inserting text without removing any"
      })
    ),
    content: S.String.pipe(
      S.annotateKey({
        description: "Replacement text for the selected span, with an empty string deleting that span"
      })
    )
  }).pipe(
    $I.annotate("TomlEdit", {
      description:
        'A non-mutating text edit: replace the span `[offset, offset + length)` with `content`. Set `length` to `0` to insert, `content` to `""` to delete.'
    })
  )
) {
  /**
   * Apply `edits` to `text`, producing a new string. Edits are applied in
   * reverse-offset order so earlier offsets stay valid; the input `edits`
   * array is not mutated. Overlapping edits are a programmer error and throw
   * as a defect — `TomlFormat` never produces them.
   *
   * **Example** (Apply edits against their original offsets)
   *
   * ```ts
   * import { TomlEdit } from "@beep/toml/TomlEdit";
   *
   * const edits = [
   *   TomlEdit.make({ offset: 4, length: 1, content: "3" }),
   *   TomlEdit.make({ offset: 10, length: 1, content: "4" }),
   * ];
   * TomlEdit.applyAll("a = 1;b = 2", edits) // => "a = 3;b = 4"
   * ```
   *
   * @category combinators
   */
  static readonly applyAll: {
    /**
     * Data-first: the text, then the edits.
     *
     * **Example** (Replace one value)
     *
     * ```ts
     * import { TomlEdit } from "@beep/toml/TomlEdit"
     *
     * TomlEdit.applyAll("a = 1", [TomlEdit.make({ offset: 4, length: 1, content: "2" })]) // => "a = 2"
     * ```
     */
    (text: string, edits: ReadonlyArray<TomlEdit>): string
    /**
     * Data-last: the edits first, for a pipe.
     *
     * **Example** (Replace one value in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { TomlEdit } from "@beep/toml/TomlEdit"
     *
     * pipe("a = 1", TomlEdit.applyAll([TomlEdit.make({ offset: 4, length: 1, content: "2" })])) // => "a = 2"
     * ```
     */
    (edits: ReadonlyArray<TomlEdit>): (text: string) => string
  } = dual(2, (text: string, edits: ReadonlyArray<TomlEdit>): string => {
    const sorted = A.sort(
      edits,
      Order.mapInput(Order.flip(Order.Number), (edit: TomlEdit) => edit.offset)
    )
    for (const [upper, lower] of A.zip(sorted, A.drop(sorted, 1))) {
      if (lower.offset + lower.length > upper.offset) {
        defect(
          TomlEditInvariantError.make({
            message: `TomlEdit.applyAll received overlapping edits at offsets ${lower.offset} and ${upper.offset} — overlapping edits are a programmer error`
          })
        )
      }
    }
    let result = text
    for (const edit of sorted) {
      result = Str.slice(0, edit.offset)(result) + edit.content + Str.slice(edit.offset + edit.length)(result)
    }
    return result
  })
}
export declare namespace TomlEdit {
  /**
   * `TomlEdit` as it is encoded.
   *
   * @see {@link TomlEdit} for the schema that checks fields such as `offset` and `length`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly length: number
    readonly content: string
  }
}
