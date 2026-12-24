/**
 * The import counts every match (its matching) and holds which column fills each of the app's fifteen fields as one
 * text, the headings' own choices included, because one match can move more than one field's column.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { columnsVocabulary } from "../../internal/pascalReviewText.ts"

/**
 * Which column fills each field, as one text
 *
 * **Details**
 *
 * Which column fills each of the fifteen fields, as the one text an encoder writes for it; "none, on purpose" is a
 * value in it. No rule reads inside it: a match is the same as another when its text is.
 *
 * @see {@link Columns.Encoded} for the columns supplied as a string
 * @category models
 */
export const Columns = S.String.pipe(
  S.decodeTo(S.String.check(S.isMaxLength(10_000)), columnsVocabulary),
  $I.annotate("Columns", {
    description: "Which column fills each field, as one text"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Columns = typeof Columns.Type
export declare namespace Columns {
  /**
   * The `Columns` shape as it is encoded.
   *
   * @see {@link Columns} for the schema that checks the columns supplied as a string
   * @category models
   */
  export type Encoded = string
}
