/**
 * The cursor a paged query of a draft hands out: the place the next page starts from, a whole number written as text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The place a paged query handed out as its cursor
 *
 * **Details**
 *
 * A text that is not a whole number from 0 was never handed out: the query reads it as past the end.
 *
 * @see {@link PageCursor.Encoded} for the page cursor supplied as a string
 * @category models
 */
export const PageCursor = S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("PageCursor", { description: "The place a paged query handed out as its cursor" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type PageCursor = typeof PageCursor.Type
export declare namespace PageCursor {
  /**
   * The cursor as the query hands it out.
   *
   * @see {@link PageCursor} for the schema that checks the page cursor supplied as a string
   * @category models
   */
  export type Encoded = string
}
