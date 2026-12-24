/**
 * What an act is called on screen, kept with the act for the history, and what an undo is called.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * What an act is called on screen
 *
 * **Details**
 *
 * What an act is called on screen, kept with the act for the history: at most 200 characters.
 *
 * @see {@link Label.Encoded} for the label supplied as a string
 * @category models
 */
export const Label = S.String.check(S.isMaxLength(200)).pipe(
  $I.annotate("Label", { description: "What an act is called on screen" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Label = typeof Label.Type
export declare namespace Label {
  /**
   * The `Label` shape as it is encoded.
   *
   * @see {@link Label} for the schema that checks the label supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What an undo is called among the acts the import counts, a row's undo or a group's.
 *
 * @category constants
 */
export const UNDO_LABEL = "undo"
