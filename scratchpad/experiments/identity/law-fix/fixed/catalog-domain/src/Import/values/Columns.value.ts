/**
 * The import counts every match (its matching) and holds which column fills each of the app's fifteen fields as one
 * text, the headings' own choices included, because one match can move more than one field's column.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Which column fills each of the fifteen fields, as the one text an encoder writes for it; "none, on purpose" is a
 * value in it. No rule reads inside it: a match is the same as another when its text is.
 */
export const Columns = S.String.check(S.isMaxLength(10_000)).pipe($I.annotate("Columns", {
  description: "Which column fills each field, as one text"
}))
/** The decoded value of `Columns`. */
export type Columns = typeof Columns.Type
/** `Columns` on the wire. */
export declare namespace Columns {
  export type Encoded = string
}
