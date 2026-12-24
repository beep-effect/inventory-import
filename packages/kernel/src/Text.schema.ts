/**
 * Three kinds of value the contract has many of, each said once: a name for the screen, a sentence for the person,
 * and a moment the server recorded.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A name people read. Not unique and can change, so it never decides a permission
 *
 * **Details**
 *
 * A name people read: 1 to 200 characters with at least one that is not a space. Not unique and can change, so it
 * never decides a permission; people are told apart by id.
 *
 * @see {@link DisplayName.Encoded} for the display name supplied as a string
 * @category models
 */
export const DisplayName = S.String.check(S.isMinLength(1), S.isMaxLength(200), S.isPattern(/\S/)).pipe(
  $I.annotate("DisplayName", {
    description: "A name people read. Not unique and can change, so it never decides a permission",
    examples: ["Marcus Oyelaran"]
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type DisplayName = typeof DisplayName.Type

export declare namespace DisplayName {
  /**
   * The display name as text before validation.
   *
   * @see {@link DisplayName} for the schema that checks the display name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What happened and what to do, in words for the person. A screen can show it as it is
 *
 * **Details**
 *
 * A sentence for the person: what happened and what to do. A screen can show it as it is; it never repeats what a
 * request sent.
 *
 * @see {@link Sentence.Encoded} for the sentence supplied as a string
 * @category models
 */
export const Sentence = S.String.check(S.isMinLength(1), S.isMaxLength(1000), S.isPattern(/\S/)).pipe(
  $I.annotate("Sentence", {
    description: "What happened and what to do, in words for the person. A screen can show it as it is"
  })
)

export type Sentence = typeof Sentence.Type

export declare namespace Sentence {
  /**
   * The words shown to the person, encoded as text.
   *
   * @see {@link Sentence} for the schema that checks the sentence supplied as a string
   * @category models
   */
  export type Encoded = string
}

// The first and last moments whose ISO text has a four-digit year. Past 9999 `toISOString` writes a sign and six
// digits (`+010000-…`), which sorts before 1970: a store that compares the text, or a list sorted by it, would put
// that moment in the wrong place. The same bound as the D1 driver's `D1Instant`, so what the contract accepts the
// store can hold.
const earliest = DateTime.makeUnsafe("0000-01-01T00:00:00.000Z")
const latest = DateTime.makeUnsafe("9999-12-31T23:59:59.999Z")
const isBetweenMoments = S.makeIsBetween({ order: DateTime.Order })

const writtenInstant =
  /^(?:[0-9]{4}|[+-][0-9]{6})-[0-9]{2}-[0-9]{2}[Tt](?:(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:\.[0-9]+)?)?|24:00(?::00(?:\.0+)?)?)(?:[Zz]|[+-](?:[01][0-9]|2[0-3]):?[0-5][0-9])(?![\s\S])/

// Validate the written day before applying the offset. The native parser can otherwise roll February 30 into March.
const isWrittenCalendarDay = (text: string): boolean => {
  const expanded = Str.startsWith("+")(text) || Str.startsWith("-")(text)
  const day = Str.slice(0, expanded ? 13 : 10)(text)
  const canonical = Str.startsWith("+00")(day) ? Str.slice(3)(day) : day
  return O.exists(DateTime.make(`${day}T00:00:00.000Z`), (moment) => DateTime.formatIsoDateUtc(moment) === canonical)
}

const InstantText = S.String.check(
  S.isPattern(writtenInstant, {
    description: "An ISO date-time with Z or a numeric offset"
  }),
  S.makeFilter(isWrittenCalendarDay, {
    expected: "a real Gregorian calendar day",
    description: "The written date must exist on the Gregorian calendar"
  })
)

/**
 * A moment the server recorded, as an ISO 8601 instant in UTC
 *
 * **Details**
 *
 * Decode an ISO date-time with an explicit zone into `DateTime.Utc`. The normalized year must have four digits.
 * Encoding uses UTC with millisecond precision so the text sorts in time order.
 *
 * @see {@link Instant.Encoded} for the instant supplied as a string
 * @category models
 */
export const Instant = InstantText.pipe(S.decodeTo(S.DateTimeUtcFromString))
  .check(
    isBetweenMoments(
      { minimum: earliest, maximum: latest },
      {
        description: "Between 0000-01-01 and 9999-12-31 in UTC, where ISO text sorts as time"
      }
    )
  )
  .pipe(
    $I.annotate("Instant", { description: "A moment the server recorded, as an ISO 8601 instant in UTC" }),
    // The wire side named too: inside a `S.Result` the document is written from the wire side alone, and an unnamed
    // one would be a second, different copy of every schema that holds an instant.
    S.annotateEncoded(
      $I.named("Instant", {
        description: "A moment the server recorded, as an ISO 8601 instant in UTC"
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeOption: S.decodeOption(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

export type Instant = typeof Instant.Type

export declare namespace Instant {
  /**
   * An ISO 8601 instant in UTC, encoded as text.
   *
   * @see {@link Instant} for the schema that checks the instant supplied as a string
   * @category models
   */
  export type Encoded = string
}
