/**
 * One cell's editing: reading, editing, saving or refused.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CellEdit, EditProblem, EditValue, Revision } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"
import { Refusal } from "./Refusal.value.ts"

// A problem as a field, keeping its brand: an annotated key of an opaque schema is typed as its struct.
const problemKey = (description: string) => S.Opaque<EditProblem>()(EditProblem.annotateKey({ description }))

/**
 * One cell's editing: reading, editing, saving or refused.
 *
 * **Details**
 *
 * One cell's editing: reading, editing a draft, saving, refused with the draft kept, or met by a newer save.
 *
 * @see {@link State.Encoded} for the input alternatives including `Reading.Encoded` and `Editing.Encoded`
 * @category models
 */
export const State = S.TaggedUnion({
  Reading: {},
  Editing: {
    draft: S.String.pipe(S.annotateKey({ description: "What is in the box, as typed." })),
    problem: S.Option(EditProblem).pipe(S.annotateKey({ description: "Why the last confirm was refused." })),
    before: EditValue.pipe(S.annotateKey({ description: "The value the editor opened on." })),
    revision: Revision.pipe(S.annotateKey({ description: "The revision the editor opened on." }))
  },
  Saving: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, kept for a refusal." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit on its way." }))
  },
  Refused: {
    draft: S.String.pipe(S.annotateKey({ description: "What was typed, still in the box." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit the source refused." })),
    refusal: Refusal.pipe(S.annotateKey({ description: "Which refusal." })),
    problem: problemKey("The source's words.")
  },
  Conflicted: {
    draft: S.String.pipe(S.annotateKey({ description: "What the person typed." })),
    edit: CellEdit.pipe(S.annotateKey({ description: "The edit that met a newer save; its after is theirs." })),
    stored: EditValue.pipe(S.annotateKey({ description: "This cell's value as stored now." })),
    revision: Revision.pipe(S.annotateKey({ description: "The stored record's revision." }))
  }
}).pipe($I.annotate("State", { description: "One cell's editing: reading, editing, saving or refused." }))

export type State = typeof State.Type

export declare namespace State {
  /**
   * No editor is open.
   *
   * @category models
   */
  export type Reading = Extract<State, { readonly _tag: "Reading" }>
  /**
   * Encoded forms of {@link Reading}.
   *
   * @category models
   */
  export namespace Reading {
    /**
     * Encoded form of {@link Reading}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reading"
    }
  }
  /**
   * The editor is open on a draft.
   *
   * @category models
   */
  export type Editing = Extract<State, { readonly _tag: "Editing" }>
  /**
   * Encoded forms of {@link Editing}.
   *
   * @category models
   */
  export namespace Editing {
    /**
     * Encoded form of {@link Editing}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Editing"
      readonly draft: string
      readonly problem: O.Option<EditProblem.Encoded>
      readonly before: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * A save is on its way.
   *
   * @category models
   */
  export type Saving = Extract<State, { readonly _tag: "Saving" }>
  /**
   * Encoded forms of {@link Saving}.
   *
   * @category models
   */
  export namespace Saving {
    /**
     * Encoded form of {@link Saving}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Saving"
      readonly draft: string
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * The source refused the save.
   *
   * @category models
   */
  export type Refused = Extract<State, { readonly _tag: "Refused" }>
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
      readonly draft: string
      readonly edit: CellEdit.Encoded
      readonly refusal: Refusal.Encoded
      readonly problem: EditProblem.Encoded
    }
  }
  /**
   * The save met someone else's newer save.
   *
   * @category models
   */
  export type Conflicted = Extract<State, { readonly _tag: "Conflicted" }>
  /**
   * Encoded forms of {@link Conflicted}.
   *
   * @category models
   */
  export namespace Conflicted {
    /**
     * Encoded form of {@link Conflicted}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Conflicted"
      readonly draft: string
      readonly edit: CellEdit.Encoded
      readonly stored: EditValue.Encoded
      readonly revision: Revision.Encoded
    }
  }
  /**
   * Encoded form of {@link State}.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Reading.Encoded` and `Editing.Encoded`
   * @category models
   */
  export type Encoded = Reading.Encoded | Editing.Encoded | Saving.Encoded | Refused.Encoded | Conflicted.Encoded
}
