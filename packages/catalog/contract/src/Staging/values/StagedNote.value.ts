/**
 * Something the reader did, skipped or noticed in a file, as the sentence it wrote.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { RowNumber, maxRowNumber } from "../../values/RowNumber.value.ts"

/**
 * The longest sentence a staged reader note can store.
 *
 * @category constants
 */
export const maxStagedNoteMessageLength = 4000

/**
 * Something the reader did, skipped or noticed, as the sentence it wrote
 *
 * @see {@link StagedNote.Encoded} for fields such as `kind` and `level`
 * @category models
 */
export class StagedNote extends S.Opaque<StagedNote, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9]{0,39}$/)).annotateKey({
      description:
        "What kind of note it is, as the reader names it: one word with an initial letter (BlankRows). Not a closed list, so a note a later reader writes still stages",
      examples: ["BlankRows"]
    }),
    level: S.Literals(["Info", "Warning"]).annotateKey({ description: "warning: something the person should look at" }),
    message: S.String.check(S.isMinLength(1), S.isMaxLength(maxStagedNoteMessageLength)).annotateKey({
      description: "The sentence the reader wrote: never empty"
    }),
    // A note names rows of the file, not only rows of data: blank rows, a second table, a merge down the sheet. Each is
    // named once, so the list is never longer than a file can number rows, however few of them are data.
    rows: S.Array(RowNumber).check(S.isMaxLength(maxRowNumber)).annotateKey({
      description:
        "The rows of the file it is about, each once, as Excel numbers them, data or not; empty when it is about the whole file, or when the file's notes name more rows than can be stored and the sentence alone counts them"
    })
  }).pipe(
    $I.annotate("StagedNote", {
      description: "Something the reader did, skipped or noticed, as the sentence it wrote"
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace StagedNote {
  /**
   * The encoded value of `StagedNote`, written out.
   *
   * @see {@link StagedNote} for the schema that checks fields such as `kind` and `level`
   * @category models
   */
  export interface Encoded {
    readonly kind: string
    readonly level: "Info" | "Warning"
    readonly message: string
    readonly rows: ReadonlyArray<RowNumber.Encoded>
  }
}
