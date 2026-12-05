/**
 * The source's answer to a save.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { EditProblem, EditValue, Revision } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"
import { Refusal } from "./Refusal.value.ts"

// A problem as a field, keeping its brand: an annotated key of an opaque schema is typed as its struct.
const problemKey = (description: string) => S.Opaque<EditProblem>()(EditProblem.annotateKey({ description }))

/**
 * What the source answered to a save, as the cell needs it; the stored row itself goes to the rows.
 *
 * @category models
 */
export const SaveAnswer = S.TaggedUnion({
  Saved: { saved: Revision.pipe(S.annotateKey({ description: "The revision the save wrote." })) },
  Refused: {
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal." })),
    problem: problemKey("The source's words.")
  },
  ChangedMeanwhile: {
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now." })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision." }))
  }
}).pipe($I.annotate("SaveAnswer", { description: "The source's answer to one save." }))

/**
 * Runtime type of {@link SaveAnswer}.
 *
 * @category models
 */
export type SaveAnswer = typeof SaveAnswer.Type

/**
 * Companion namespace for {@link SaveAnswer}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace SaveAnswer {
  /**
   * The save was stored.
   *
   * @category type-level
   */
  export type Saved = Extract<SaveAnswer, { readonly _tag: "Saved" }>
  /**
   * Encoded forms of {@link Saved}.
   *
   * @category type-level
   */
  export namespace Saved {
    /**
     * Encoded form of {@link Saved}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Saved"
      readonly saved: Revision.Encoded
    }
  }
  /**
   * The source refused, carrying no row.
   *
   * @category type-level
   */
  export type Refused = Extract<SaveAnswer, { readonly _tag: "Refused" }>
  /**
   * Encoded forms of {@link Refused}.
   *
   * @category type-level
   */
  export namespace Refused {
    /**
     * Encoded form of {@link Refused}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly refusal: Refusal.Encoded
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * Someone saved the record meanwhile.
   *
   * @category type-level
   */
  export type ChangedMeanwhile = Extract<SaveAnswer, { readonly _tag: "ChangedMeanwhile" }>
  /**
   * Encoded forms of {@link ChangedMeanwhile}.
   *
   * @category type-level
   */
  export namespace ChangedMeanwhile {
    /**
     * Encoded form of {@link ChangedMeanwhile}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "ChangedMeanwhile"
      readonly stored: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * Encoded form of {@link SaveAnswer}.
   *
   * @category type-level
   */
  export type Encoded = Saved.Encoded | Refused.Encoded | ChangedMeanwhile.Encoded
}
