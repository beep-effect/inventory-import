/**
 * A stock number: a whole number from 0, no higher than stays exact in JavaScript and SQLite.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** The most a stock number may be, so it stays an exact integer in JavaScript and SQLite. */
export const maxCount = 999_999_999_999

/** A stock number, or a count of days: a whole number from 0 to `maxCount`. */
export const Count = S.Int.check(S.isGreaterThanOrEqualTo(0), S.isLessThanOrEqualTo(maxCount)).pipe(
  $I.annotate("Count", { description: "A stock number, or a count of days: a whole number from 0 to `maxCount`." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
/** The decoded value of `Count`. */
export type Count = typeof Count.Type
/** The encoded value of `Count`, written out. */
export declare namespace Count {
  export type Encoded = number
}
