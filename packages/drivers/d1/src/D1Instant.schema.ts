/**
 * A moment as D1 stores it: ISO 8601 text in UTC. SQLite compares TEXT byte by byte, so a statement that asks
 * `createdAt < before` is right only while the text sorts as the moment does. The rules not to break: only years 0000
 * to 9999 are written; past them `toISOString` writes a sign and six digits (`+010000-…`), which sorts before 1970.
 * And only the one text each moment is written as is read back: `2026-11-22T11:00:00+01:00` is the same moment as
 * `2026-11-22T10:00:00.000Z` but sorts after `2026-11-22T10:30:00.000Z`, so a row holding it would be in the wrong
 * place in every comparison. Before this was required, no row on this machine's databases held any other text
 * (an audit of 2026-12-01).
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/** The first and last moments whose ISO text has a four-digit year. */
const earliest = DateTime.makeUnsafe("0000-01-01T00:00:00.000Z")
const latest = DateTime.makeUnsafe("9999-12-31T23:59:59.999Z")

const isBetweenMoments = S.makeIsBetween({ order: DateTime.Order })

/** The text is the one this schema writes for its moment: UTC, milliseconds, `Z`, nothing else. */
const isWrittenForm = (text: string): boolean =>
  O.match(DateTime.make(text), {
    onNone: () => false,
    onSome: (moment) => moment.pipe(DateTime.toUtc, DateTime.formatIso) === text
  })

const WrittenText = S.String.check(
  S.makeFilter(isWrittenForm, {
    title: "The written form",
    description: "ISO 8601 text in UTC exactly as it is written: YYYY-MM-DDTHH:mm:ss.sssZ",
    expected: "an instant written as YYYY-MM-DDTHH:mm:ss.sssZ in UTC"
  })
)

/**
 * A moment a statement binds or a row holds, as ISO 8601 text in UTC with a four-digit year: the text sorts as the
 * moments do, so a comparison in SQL is a comparison in time. A `DateTime.Utc` in code.
 *
 * **Example** (A cut-off bound as text)
 *
 * ```ts broken
 * import { D1Instant } from "@beep/d1/D1Instant"
 *
 * const Request = S.Struct({ before: D1Instant }) // encodes `before` as "2026-11-22T10:00:00.000Z"
 * ```
 *
 * @category schemas
 */
export const D1Instant = WrittenText.pipe(S.decodeTo(S.DateTimeUtc, SchemaTransformation.dateTimeUtcFromString))
  .check(
    isBetweenMoments(
      { minimum: earliest, maximum: latest },
      {
        title: "A four-digit year",
        description: "Between 0000-01-01 and 9999-12-31 in UTC, where ISO text sorts as time"
      }
    )
  )
  .pipe(
    $I.annotate("D1Instant", {
      description: "A moment as D1 stores it: ISO 8601 text in UTC with a four-digit year, which sorts as time"
    }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      is: S.is(schema)
    }))
  )

/**
 * The decoded value of `D1Instant`.
 *
 * @category models
 */
export type D1Instant = typeof D1Instant.Type

/**
 * `D1Instant` as it is stored: its ISO 8601 text.
 *
 * @category models
 */
export declare namespace D1Instant {
  export type Encoded = string
}
