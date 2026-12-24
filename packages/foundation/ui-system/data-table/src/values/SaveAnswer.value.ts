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
 * The source's answer to one save.
 *
 * **Details**
 *
 * What the source answered to a save, as the cell needs it; the stored row itself goes to the rows.
 *
 * @see {@link SaveAnswer.Encoded} for the input alternatives including `Saved.Encoded` and `Refused.Encoded`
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

export type SaveAnswer = typeof SaveAnswer.Type

export declare namespace SaveAnswer {
  /**
   * The save was stored.
   *
   * @category models
   */
  export type Saved = Extract<SaveAnswer, { readonly _tag: "Saved" }>
  /**
   * Encoded forms of {@link Saved}.
   *
   * @category models
   */
  export namespace Saved {
    /**
     * Encoded form of {@link Saved}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Saved"
      readonly saved: Revision.Encoded
    }
  }
  /**
   * The source refused, carrying no row.
   *
   * @category models
   */
  export type Refused = Extract<SaveAnswer, { readonly _tag: "Refused" }>
  /**
   * Encoded forms of {@link Refused}.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * Encoded form of {@link Refused}.
     *
     * @category models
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
   * @category models
   */
  export type ChangedMeanwhile = Extract<SaveAnswer, { readonly _tag: "ChangedMeanwhile" }>
  /**
   * Encoded forms of {@link ChangedMeanwhile}.
   *
   * @category models
   */
  export namespace ChangedMeanwhile {
    /**
     * Encoded form of {@link ChangedMeanwhile}.
     *
     * @category models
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
   * @see {@link SaveAnswer} for the schema that distinguishes the cases including `Saved.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Saved.Encoded | Refused.Encoded | ChangedMeanwhile.Encoded
}
