/**
 * Work the atoms run after an editor's step.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CellEdit, SavedEdit } from "@beep/table-schema/Edit"

import { $I } from "../internal/identity.ts"
import { Leave } from "./Leave.value.ts"

/**
 * Work the atoms run after an editor's step.
 *
 * **Details**
 *
 * Work the atoms run after an editor's step: send a save, move focus as the person left, log a stored edit.
 *
 * @see {@link Intent.Encoded} for the input alternatives including `Save.Encoded` and `Move.Encoded`
 * @category models
 */
export const Intent = S.TaggedUnion({
  Save: { edit: CellEdit.pipe(S.annotateKey({ description: "The edit to send." })) },
  Move: { leave: Leave.pipe(S.annotateKey({ description: "Where focus goes." })) },
  Log: { saved: SavedEdit.pipe(S.annotateKey({ description: "The edit the source stored." })) }
}).pipe($I.annotate("Intent", { description: "Work the atoms run after an editor's step." }))

export type Intent = typeof Intent.Type

export declare namespace Intent {
  /**
   * Send a save.
   *
   * @category models
   */
  export type Save = Extract<Intent, { readonly _tag: "Save" }>
  /**
   * Encoded forms of {@link Save}.
   *
   * @category models
   */
  export namespace Save {
    /**
     * Encoded form of {@link Save}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Save"
      readonly edit: CellEdit.Encoded
    }
  }
  /**
   * Move focus.
   *
   * @category models
   */
  export type Move = Extract<Intent, { readonly _tag: "Move" }>
  /**
   * Encoded forms of {@link Move}.
   *
   * @category models
   */
  export namespace Move {
    /**
     * Encoded form of {@link Move}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Move"
      readonly leave: Leave.Encoded
    }
  }
  /**
   * Log a stored edit.
   *
   * @category models
   */
  export type Log = Extract<Intent, { readonly _tag: "Log" }>
  /**
   * Encoded forms of {@link Log}.
   *
   * @category models
   */
  export namespace Log {
    /**
     * Encoded form of {@link Log}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Log"
      readonly saved: SavedEdit.Encoded
    }
  }
  /**
   * Encoded form of {@link Intent}.
   *
   * @see {@link Intent} for the schema that distinguishes the cases including `Save.Encoded` and `Move.Encoded`
   * @category models
   */
  export type Encoded = Save.Encoded | Move.Encoded | Log.Encoded
}
