/**
 * A day picked in the filter menu against a column of instants (a Timestamp), as today's reads it: "is" a day keeps
 * the instants from its start to the start of the next, "before" a day ends at its start, "on or before" at its end,
 * "after" begins after its end, "on or after" at its start, and "between" two days runs from the start of the first to
 * the end of the last. Each is written as the port's bounds on the instant, so the interpreter and the port's checks
 * stay as they are, and read back as the day it was written from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ConditionOperator } from "@beep/table-schema/Condition"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertySelector, PropertyType } from "@beep/table-schema/Property"

import type { PropertyDescription } from "./Metadata.rules.ts"
import type { RowDraft } from "./values/FilterMenuState.value.ts"

type ObjectFilter = FilterModel.ObjectFilter

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/

// A day's text matched as its whole, its year, month and day, each read as a number.
const readDayParts = S.decodeUnknownOption(S.Tuple([S.Unknown, S.Finite, S.Finite, S.Finite]))

// A picked day is the reader's own, in the browser's zone (decision a-picked-day-is-read-in-the-readers-zone), as
// today's filter reads it (`startOfDay` and `endOfDay` set the local clock): each person filters by their own
// calendar, and "today" is the day their clock says. Every instant below is made and read here, so another zone
// changes this one place.
const localInstant: {
  (later: number, hours: number, minutes: number, seconds: number, ms: number): (day: string) => O.Option<DateTime.Utc>
  (day: string, later: number, hours: number, minutes: number, seconds: number, ms: number): O.Option<DateTime.Utc>
} = dual(
  6,
  (day: string, later: number, hours: number, minutes: number, seconds: number, ms: number): O.Option<DateTime.Utc> =>
    O.fromNullishOr(dayPattern.exec(day)).pipe(
      O.flatMap((match) => readDayParts(A.map(match, Number))),
      O.flatMap(([, year, month, date]) => {
        const made = DateTime.mutate(DateTime.makeUnsafe(0), (draft) => {
          draft.setFullYear(year, month - 1, date + later)
          draft.setHours(hours, minutes, seconds, ms)
        })
        // A day that does not exist (the thirtieth of February) rolls into the next month: it is not a day.
        return later === 0 && dayOf(made) !== day ? O.none() : O.some(made)
      })
    )
)

const startOf = (day: string) => localInstant(day, 0, 0, 0, 0, 0)
const endOf = (day: string) => localInstant(day, 0, 23, 59, 59, 999)
const nextStartOf = (day: string) => localInstant(day, 1, 0, 0, 0, 0)

// The day an instant falls on, in the reader's zone, written year-month-day.
const dayOf = (instant: DateTime.Utc): string => {
  const local = DateTime.toDate(instant)
  const two = (value: number) => pipe(String(value), Str.padStart(2, "0"))
  return `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`
}

const iso = (instant: DateTime.Utc): string => DateTime.formatIso(instant)

/**
 * The day an instant falls on for the reader, written year-month-day: today, given now. Read in the same zone as every
 * other day here (the reader's zone, as decided above), so a relative range starts on the day the reader's calendar
 * says.
 *
 * @category getters
 */
export const todayOf = (now: DateTime.Utc): string => dayOf(now)

/**
 * Whether a column holds instants: its days are read by these rules, not by its own codec.
 *
 * @category predicates
 */
export const holdsInstants = (column: { readonly property: PropertyDescription }): boolean =>
  PropertyType.guards.Timestamp(column.property.definition.dataType)

/**
 * The port's filter for a day picked against a column of instants, or none for a comparison a day does not drive or
 * a text that is not a day (a range needs both, in order).
 *
 * @category converting
 */
export const instantFilterOfDays: {
  /**
   * Data-last: the comparison and the days first, for a pipe from the property.
   *
   * **Example** (A range with one end drives no filter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { instantFilterOfDays } from "@inventory/data-table/DayOnInstant.rules"
   *
   * pipe(PropertyApiName.make("received"), instantFilterOfDays("Between", ["2026-12-05"])) // => O.none()
   * ```
   */
  (operator: ConditionOperator, days: ReadonlyArray<string>): (property: PropertyApiName) => O.Option<ObjectFilter>
  /**
   * Data-first: the property, the comparison and the days.
   *
   * **Example** (A day picked for Is)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { instantFilterOfDays } from "@inventory/data-table/DayOnInstant.rules"
   *
   * O.isSome(instantFilterOfDays(PropertyApiName.make("received"), "Is", ["2026-12-05"])) // => true
   * ```
   */
  (property: PropertyApiName, operator: ConditionOperator, days: ReadonlyArray<string>): O.Option<ObjectFilter>
} = dual(
  3,
  (property: PropertyApiName, operator: ConditionOperator, days: ReadonlyArray<string>): O.Option<ObjectFilter> => {
    const first = O.filter(A.get(days, 0), Str.isNonEmpty)
    const isDay = (start: DateTime.Utc) => (next: DateTime.Utc) =>
      FilterBehavior.every([FilterBehavior.gte(property, iso(start)), FilterBehavior.lt(property, iso(next))])
    const on = (day: string) => O.zipWith(startOf(day), nextStartOf(day), (start, next) => isDay(start)(next))
    const bound: {
      (
        leaf: (property: PropertyApiName, operand: string) => ObjectFilter
      ): (instant: (day: string) => O.Option<DateTime.Utc>) => O.Option<ObjectFilter>
      (
        instant: (day: string) => O.Option<DateTime.Utc>,
        leaf: (property: PropertyApiName, operand: string) => ObjectFilter
      ): O.Option<ObjectFilter>
    } = dual(
      2,
      (
        instant: (day: string) => O.Option<DateTime.Utc>,
        leaf: (property: PropertyApiName, operand: string) => ObjectFilter
      ): O.Option<ObjectFilter> =>
        first.pipe(
          O.flatMap(instant),
          O.map((at) => leaf(property, iso(at)))
        )
    )
    return ConditionOperator.matchOrElse(
      operator,
      {
        Is: () => O.flatMap(first, on),
        IsNot: () => first.pipe(O.flatMap(on), O.map(FilterBehavior.not)),
        Lt: () => bound(startOf, FilterBehavior.lt),
        Gte: () => bound(startOf, FilterBehavior.gte),
        Lte: () => bound(endOf, FilterBehavior.lte),
        Gt: () => bound(endOf, FilterBehavior.gt),
        Between: () =>
          first.pipe(
            O.flatMap(startOf),
            O.zipWith(A.get(days, 1).pipe(O.filter(Str.isNonEmpty), O.flatMap(endOf)), (start, end) => ({
              start,
              end
            })),
            O.filter(({ start, end }) => DateTime.toEpochMillis(start) <= DateTime.toEpochMillis(end)),
            O.map(({ start, end }) =>
              FilterBehavior.every([FilterBehavior.gte(property, iso(start)), FilterBehavior.lte(property, iso(end))])
            )
          )
      },
      () => O.none<ObjectFilter>()
    )
  }
)

// An instant written as text (never a bare day), read.
const instantOf = (value: unknown): O.Option<DateTime.Utc> =>
  P.isString(value) && Str.includes("T")(value) ? DateTime.make(value) : O.none()

const nameOf = (filter: FilterModel.PropertyFilter): O.Option<PropertyApiName> =>
  PropertySelector.matchOrElse(filter.property, { Property: ({ apiName }) => O.some(apiName) }, () => O.none())

// The day an instant starts, or ends, exactly: a bound these rules wrote.
const boundsDay =
  (edge: (day: string) => O.Option<DateTime.Utc>) =>
  (value: unknown): O.Option<string> =>
    O.flatMap(instantOf(value), (instant) => {
      const day = dayOf(instant)
      return pipe(
        edge(day),
        O.filter((at) => DateTime.toEpochMillis(at) === DateTime.toEpochMillis(instant)),
        O.as(day)
      )
    })
const startsDay = boundsDay(startOf)
const endsDay = boundsDay(endOf)

/**
 * What a filter written by {@link instantFilterOfDays} reads as: its property, its comparison and its day or days.
 * None for any other filter, which reads as it always did.
 *
 * @category getters
 */
export const daysOfInstantFilter = (filter: ObjectFilter): O.Option<RowDraft> => {
  const leaf: {
    (
      found: FilterModel.PropertyFilter & { readonly value: unknown },
      day: (value: unknown) => O.Option<string>
    ): (operator: ConditionOperator) => O.Option<RowDraft>
    (
      operator: ConditionOperator,
      found: FilterModel.PropertyFilter & { readonly value: unknown },
      day: (value: unknown) => O.Option<string>
    ): O.Option<RowDraft>
  } = dual(
    3,
    (
      operator: ConditionOperator,
      found: FilterModel.PropertyFilter & { readonly value: unknown },
      day: (value: unknown) => O.Option<string>
    ): O.Option<RowDraft> =>
      O.flatMap(nameOf(found), (property) =>
        O.map(day(found.value), (text) => ({ property, operator, texts: A.of(text) }))
      )
  )
  // "is" a day: from its start to the start of the next; "between": from a start to an end.
  const range = (filters: ReadonlyArray<ObjectFilter>): O.Option<RowDraft> => {
    const onLow = (property: PropertyApiName) => (other: FilterModel.PropertyFilter) =>
      O.contains(nameOf(other), property)
    // Two filters, the first a lower bound.
    const ends = A.get(filters, 0).pipe(
      O.zipWith(A.get(filters, 1), (low, high) => [low, high] as const),
      O.filter(() => filters.length === 2)
    )
    return O.flatMap(ends, ([low, high]) => {
      if (!FilterModel.ObjectFilter.guards.Gte(low)) return O.none<RowDraft>()
      return O.flatMap(nameOf(low), (property) =>
        O.flatMap(startsDay(low.value), (from) => {
          if (FilterModel.ObjectFilter.guards.Lt(high) && onLow(property)(high)) {
            return O.flatMap(startsDay(high.value), (next) =>
              O.flatMap(nextStartOf(from), (expected) =>
                startOf(next).pipe(
                  O.filter((found) => DateTime.toEpochMillis(found) === DateTime.toEpochMillis(expected)),
                  O.map((): RowDraft => ({ property, operator: "Is", texts: A.of(from) }))
                )
              )
            )
          }
          if (FilterModel.ObjectFilter.guards.Lte(high) && onLow(property)(high)) {
            return O.map(endsDay(high.value), (to): RowDraft => ({ property, operator: "Between", texts: [from, to] }))
          }
          return O.none()
        })
      )
    })
  }
  return FilterModel.ObjectFilter.matchOrElse(
    filter,
    {
      Lt: (found) => leaf("Lt", found, startsDay),
      Gte: (found) => leaf("Gte", found, startsDay),
      Lte: (found) => leaf("Lte", found, endsDay),
      Gt: (found) => leaf("Gt", found, endsDay),
      And: ({ filters }) => range(filters),
      Not: ({ filter: inner }) =>
        FilterModel.ObjectFilter.guards.And(inner)
          ? range(inner.filters).pipe(
              O.filter((read) => ConditionOperator.is.Is(read.operator)),
              O.map((read): RowDraft => ({ ...read, operator: "IsNot" }))
            )
          : O.none()
    },
    () => O.none()
  )
}
