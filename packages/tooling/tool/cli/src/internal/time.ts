/**
 * The CLI's clock for measuring work and the numeric units its reports and runner requests use.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { CalendarDay } from "@beep/schema/LocalDate"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * Start an elapsed-time measurement. Read its effect on the success or failure path that reports the result.
 *
 * @category programs
 */
export const stopwatch = Clock.monotonicTimeNanos.pipe(
  Effect.map((start) => Effect.map(Clock.monotonicTimeNanos, (end) => Duration.nanos(end - start)))
)

/**
 * A duration carried as finite seconds.
 *
 * @see {@link Seconds.Encoded} for the seconds supplied as a number
 * @category models
 */
export const Seconds = S.Finite.pipe(
  S.decodeTo(
    S.Duration.check(S.makeFilter(Duration.isFinite)),
    SchemaTransformation.transform({ decode: Duration.seconds, encode: Duration.toSeconds })
  ),
  $I.annotate("Seconds", { description: "A duration carried as finite seconds." })
)
export type Seconds = typeof Seconds.Type
export declare namespace Seconds {
  /**
   * Finite seconds in a CLI report or runner request.
   *
   * @see {@link Seconds} for the schema that checks the seconds supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A measured duration reported in whole milliseconds.
 *
 * @see {@link WholeMillis.Encoded} for the whole millis supplied as a number
 * @category models
 */
export const WholeMillis = S.Natural.pipe(
  S.decodeTo(
    S.Duration.check(S.makeFilter((duration) => Duration.isFinite(duration) && !Duration.isNegative(duration))),
    SchemaTransformation.transform({
      decode: Duration.millis,
      encode: (duration) => Number(Duration.toNanosUnsafe(duration) / 1_000_000n)
    })
  ),
  $I.annotate("WholeMillis", { description: "A measured duration reported in whole milliseconds." })
)
export type WholeMillis = typeof WholeMillis.Type
export declare namespace WholeMillis {
  /**
   * Nonnegative whole milliseconds in a documentation report.
   *
   * @see {@link WholeMillis} for the schema that checks the whole millis supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A calendar day at UTC midnight.
 *
 * @see {@link CivilDay.Encoded} for the civil day supplied as a string
 * @category models
 */
export const CivilDay = CalendarDay.pipe(
  S.decodeTo(
    S.DateTimeUtc.annotate({
      toCodecArbitrary: () =>
        S.link<DateTime.Utc>()(CalendarDay, {
          decode: SchemaGetter.transform(DateTime.makeUnsafe),
          encode: SchemaGetter.forbiddenEncoding
        })
    }).check(
      S.makeFilter(
        (value) =>
          DateTime.Equivalence(value, DateTime.startOf(value, "day")) &&
          value.pipe(DateTime.formatIsoDateUtc, S.is(CalendarDay)),
        {
          expected: "a UTC midnight between years 1 and 9999"
        }
      )
    ),
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.transform(DateTime.makeUnsafe),
      encode: SchemaGetter.transformEffect((value: DateTime.Utc) =>
        value.pipe(DateTime.formatIsoDateUtc, (day) => CalendarDay.makeEffect(day))
      )
    })
  ),
  $I.annotate("CivilDay", { description: "A calendar day at UTC midnight." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type CivilDay = typeof CivilDay.Type
export declare namespace CivilDay {
  /**
   * A valid YYYY-MM-DD calendar label in a document.
   *
   * @see {@link CivilDay} for the schema that checks the civil day supplied as a string
   * @category models
   */
  export type Encoded = string
}
