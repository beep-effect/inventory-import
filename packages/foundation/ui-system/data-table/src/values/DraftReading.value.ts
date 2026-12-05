/**
 * What an editor's draft reads as.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { EditProblem, EditValue } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"

// A problem as a field, keeping its brand: an annotated key of an opaque schema is typed as its struct.
const problemKey = (description: string) => S.Opaque<EditProblem>()(EditProblem.annotateKey({ description }))

/**
 * What a typed or picked draft read as: a value of the column, or the problem.
 *
 * @category models
 */
export const DraftReading = S.TaggedUnion({
  Read: { value: EditValue.pipe(S.annotateKey({ description: "The value the draft reads as." })) },
  Unread: { problem: problemKey("Why the draft is not a value.") }
}).pipe($I.annotate("DraftReading", { description: "What a typed or picked draft read as." }))

/**
 * Runtime type of {@link DraftReading}.
 *
 * @category models
 */
export type DraftReading = typeof DraftReading.Type

/**
 * Companion namespace for {@link DraftReading}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace DraftReading {
  /**
   * The draft read as a value.
   *
   * @category type-level
   */
  export type Read = Extract<DraftReading, { readonly _tag: "Read" }>
  /**
   * Encoded forms of {@link Read}.
   *
   * @category type-level
   */
  export namespace Read {
    /**
     * Encoded form of {@link Read}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly value: EditValue.Encoded
    }
  }
  /**
   * The draft is not a value.
   *
   * @category type-level
   */
  export type Unread = Extract<DraftReading, { readonly _tag: "Unread" }>
  /**
   * Encoded forms of {@link Unread}.
   *
   * @category type-level
   */
  export namespace Unread {
    /**
     * Encoded form of {@link Unread}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * Encoded form of {@link DraftReading}.
   *
   * @category type-level
   */
  export type Encoded = Read.Encoded | Unread.Encoded
}
