/**
 * What an act is called on screen, kept with the act for the history, and what an undo is called.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/** What an act is called on screen, kept with the act for the history: at most 200 characters. */
export const Label = S.String.check(S.isMaxLength(200)).pipe($I.annotate("Label", { description: "What an act is called on screen" }))
/** The decoded value of `Label`: a text of at most 200 characters. */
export type Label = typeof Label.Type
/** `Label` on the wire. */
export declare namespace Label {
  export type Encoded = string
}

/** What an undo is called among the acts the import counts, a row's undo or a group's. */
export const UNDO_LABEL = "undo"
