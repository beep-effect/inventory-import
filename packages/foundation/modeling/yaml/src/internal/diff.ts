/**
 * Computes the text edits that turn one YAML text into another, for the formatter and the editor. The edits apply to the original text in any order and never overlap.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./identity.ts"

const lineSeparator = "\n"

/**
 * A plain text edit replacing a source span before facade materialization.
 *
 * **Details**
 *
 * A raw text-edit record: replace `[offset, offset + length)` with `content`.
 *
 * **Example** (Validate a source replacement)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { RawEdit } from "./diff.ts"
 *
 * S.is(RawEdit)({ offset: 0, length: 3, content: "new" }) // => true
 * ```
 *
 * @see {@link RawEdit.Encoded} for fields such as `offset` and `length`
 * @category models
 */
export class RawEdit extends S.Opaque<RawEdit, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.Finite.pipe(S.annotateKey({ description: "The source offset where replacement begins." })),
    length: S.Finite.pipe(S.annotateKey({ description: "The number of source characters to replace." })),
    content: S.String.pipe(S.annotateKey({ description: "The replacement text." }))
  }).pipe(
    $I.annotate("RawEdit", {
      description: "A plain text edit replacing a source span before facade materialization."
    })
  )
) {}

export declare namespace RawEdit {
  /**
   * `RawEdit` as it is encoded.
   *
   * @see {@link RawEdit} for the schema that checks fields such as `offset` and `length`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly length: number
    readonly content: string
  }
}

/**
 * Compute edits by diffing two strings character by character.
 *
 * **Details**
 *
 * Walks both strings from each end inward to find the common prefix and
 * suffix, then emits a single edit covering the changed region in the
 * middle. This is sufficient because both strings derive from the same AST
 * and share structural skeleton — typically only whitespace and values differ.
 *
 * For more granular edits (multiple disjoint changes), a line-level pass
 * splits the middle region into per-line edits when possible.
 *
 * This relies on the assumption that both strings share an identical
 * structural skeleton (they were produced from the same AST); a simple
 * prefix/suffix match is sufficient and a full Myers diff is unnecessary.
 *
 * **Example** (Inspect a changed scalar and unchanged text)
 *
 * ```ts
 * import { computeEdits, RawEdit } from "./diff.ts"
 *
 * computeEdits("name: Ada", "name: Eva") // => [RawEdit.make({ offset: 6, length: 2, content: "Ev" })]
 * computeEdits("name: Ada", "name: Ada").length // => 0
 * ```
 *
 * @category converting
 */
export const computeEdits: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Inspect a changed scalar and unchanged text in a pipe)
   *
   * ```ts
   * import { computeEdits, RawEdit } from "./diff.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("name: Ada", computeEdits("name: Eva")) // => [RawEdit.make({ offset: 6, length: 2, content: "Ev" })]
   * computeEdits("name: Ada", "name: Ada").length // => 0
   * ```
   */
  (modified: string): (original: string) => ReadonlyArray<RawEdit>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Inspect a changed scalar and unchanged text)
   *
   * ```ts
   * import { computeEdits, RawEdit } from "./diff.ts"
   *
   * computeEdits("name: Ada", "name: Eva") // => [RawEdit.make({ offset: 6, length: 2, content: "Ev" })]
   * computeEdits("name: Ada", "name: Ada").length // => 0
   * ```
   */
  (original: string, modified: string): ReadonlyArray<RawEdit>
} = dual(2, (original: string, modified: string): ReadonlyArray<RawEdit> => {
  if (original === modified) return []

  const minLen = Math.min(original.length, modified.length)
  const prefixLen = commonRunLength(original, modified, minLen, false)
  const lengthPastPrefix = minLen - prefixLen
  const suffixLen = commonRunLength(original, modified, lengthPastPrefix, true)

  const origStart = prefixLen
  const origEnd = original.length - suffixLen
  const modStart = prefixLen
  const modEnd = modified.length - suffixLen

  const origLines = Str.split(lineSeparator)(Str.substring(origStart, origEnd)(original))
  const modLines = Str.split(lineSeparator)(Str.substring(modStart, modEnd)(modified))

  if (origLines.length === modLines.length && origLines.length > 1) {
    return changedLineEdits(origLines, modLines, origStart)
  }

  return [
    RawEdit.make({
      offset: origStart,
      length: origEnd - origStart,
      content: Str.substring(modStart, modEnd)(modified)
    })
  ]
})

const charFrom =
  (fromEnd: boolean) =>
  (text: string) =>
  (k: number): string | undefined =>
    fromEnd ? text[text.length - 1 - k] : text[k]

const commonRunLength: {
  (original: string, modified: string, limit: number, fromEnd: boolean): number
  (modified: string, limit: number, fromEnd: boolean): (original: string) => number
} = dual(4, (original: string, modified: string, limit: number, fromEnd: boolean): number => {
  const originalAt = charFrom(fromEnd)(original)
  const modifiedAt = charFrom(fromEnd)(modified)
  let runLen = 0
  while (runLen < limit && originalAt(runLen) === modifiedAt(runLen)) runLen++
  return runLen
})

const changedLineEdits: {
  (origLines: ReadonlyArray<string>, modLines: ReadonlyArray<string>, origStart: number): ReadonlyArray<RawEdit>
  (modLines: ReadonlyArray<string>, origStart: number): (origLines: ReadonlyArray<string>) => ReadonlyArray<RawEdit>
} = dual(
  3,
  (origLines: ReadonlyArray<string>, modLines: ReadonlyArray<string>, origStart: number): ReadonlyArray<RawEdit> => {
    const edits: RawEdit[] = []
    let offset = origStart
    for (const [origLine, modLine] of A.zip(origLines, modLines)) {
      if (origLine !== modLine) {
        edits.push(
          RawEdit.make({
            offset,
            length: origLine.length,
            content: modLine
          })
        )
      }
      offset += origLine.length + lineSeparator.length
    }
    return edits
  }
)
