/**
 * D1 stores a moment as ISO 8601 text in UTC. SQLite compares the text byte by byte, so the encoded form
 * uses one spelling per instant and a four-digit year to preserve time order.
 *
 * **Details**
 *
 * Years outside 0000–9999 use a signed year that changes sort order. A timestamp with a non-UTC offset
 * may name the same instant yet sort differently. The codec accepts the canonical UTC spelling.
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
  O.exists(DateTime.make(text), (moment) => moment.pipe(DateTime.toUtc, DateTime.formatIso) === text)

const WrittenText = S.String.check(
  S.makeFilter(isWrittenForm, {
    title: "The written form",
    description: "ISO 8601 text in UTC exactly as it is written: YYYY-MM-DDTHH:mm:ss.sssZ",
    expected: "an instant written as YYYY-MM-DDTHH:mm:ss.sssZ in UTC"
  })
)

/**
 * A moment as D1 stores it: ISO 8601 text in UTC with a four-digit year, which sorts as time
 *
 * **Details**
 *
 * A statement binds the canonical text and its result decodes to a `DateTime.Utc`. SQL comparisons preserve time order within the supported range.
 *
 * **Example** (A cut-off bound as text)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { D1Instant } from "@beep/d1/D1Instant"
 *
 * const Request = S.Struct({ before: D1Instant })
 * const cutoff = "2026-11-22T10:00:00.000Z"
 * const request = (await Effect.runPromise(S.decodeEffect(Request)({ before: cutoff })))
 * const encoded = await Effect.runPromise(S.encodeEffect(Request)(request))
 * encoded.before // => cutoff
 * ```
 *
 * @see {@link D1Instant.Encoded} for the d1 instant supplied as a string
 * @category models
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

export type D1Instant = typeof D1Instant.Type

export declare namespace D1Instant {
  /**
   * The canonical UTC instant stored as ISO 8601 text.
   *
   * @see {@link D1Instant} for the schema that checks the d1 instant supplied as a string
   * @category models
   */
  export type Encoded = string
}
