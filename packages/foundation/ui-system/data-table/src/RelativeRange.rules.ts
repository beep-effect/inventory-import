/**
 * Relative date ranges, pure: the days a range covers given today, and a query with each column kept within its range
 * written into its filter as those days, which the interpreter, the facets and the summary then run as any other
 * condition. Today comes in from outside (`TableSource.held` reads it from the clock when the query runs).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyType } from "@beep/table-schema/Property"
import type { RelativeRange, WithinRange } from "@beep/table-schema/RelativeRange"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { instantFilterOfDays } from "./DayOnInstant.rules.ts"
import type { Metadata } from "./Metadata.rules.ts"

/**
 * The first and the last day of a range, both written year-month-day and both in it.
 *
 * @category models
 */
export interface RangeDays {
  readonly from: string
  readonly to: string
}

// A day as a midnight in UTC: days are counted on the calendar, so no zone moves them.
const dayAt = (day: string): DateTime.Utc => DateTime.makeUnsafe(`${day}T00:00:00.000Z`)
const written = (at: DateTime.Utc): string => DateTime.formatIsoDateUtc(at)

// Each quick choice counts today, and This month and This year are the whole month and year, as
// the decision "a quick range counts today and the whole month" says.
const rangeDays: { readonly [K in RelativeRange]: (today: DateTime.Utc) => RangeDays } = {
  Last7Days: (today) => ({ from: today.pipe(DateTime.subtract({ days: 6 }), written), to: written(today) }),
  Last30Days: (today) => ({ from: today.pipe(DateTime.subtract({ days: 29 }), written), to: written(today) }),
  ThisMonth: (today) => ({
    from: today.pipe(DateTime.startOf("month"), written),
    to: today.pipe(DateTime.endOf("month"), written)
  }),
  ThisYear: (today) => ({
    from: today.pipe(DateTime.startOf("year"), written),
    to: today.pipe(DateTime.endOf("year"), written)
  })
}

/**
 * The days a relative range covers, given today's day.
 *
 * @category getters
 */
export const daysOf: {
  /**
   * Data-last: today's day first, for a pipe from the range.
   *
   * **Example** (The last seven days end today)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { daysOf } from "@inventory/data-table/RelativeRange.rules"
   *
   * pipe("Last7Days" as const, daysOf("2026-12-05")).from // => "2026-11-29"
   * ```
   */
  (today: string): (range: RelativeRange) => RangeDays
  /**
   * Data-first: the range and today's day.
   *
   * **Example** (This month runs to its last day)
   *
   * ```ts
   * import { daysOf } from "@inventory/data-table/RelativeRange.rules"
   *
   * daysOf("ThisMonth", "2026-12-05").to // => "2026-12-31"
   * ```
   */
  (range: RelativeRange, today: string): RangeDays
} = dual(2, (range: RelativeRange, today: string): RangeDays => rangeDays[range](dayAt(today)))

// The filters of one column kept within its range today, ANDed with the others: the range's own, or one that keeps no
// row where the column cannot hold the range.
const rangeFilters: {
  (today: string, within: WithinRange): <Row>(metadata: Metadata<Row>) => ReadonlyArray<FilterModel.ObjectFilter>
  <Row>(metadata: Metadata<Row>, today: string, within: WithinRange): ReadonlyArray<FilterModel.ObjectFilter>
} = dual(
  3,
  <Row>(metadata: Metadata<Row>, today: string, within: WithinRange): ReadonlyArray<FilterModel.ObjectFilter> => {
    const { property, range } = within
    const days = daysOf(range, today)
    const type = O.map(
      A.findFirst(metadata.ordered, (reader) => reader.name === property),
      (reader) => reader.definition.dataType
    )
    return type.pipe(
      O.flatMap((found) =>
        PropertyType.guards.Timestamp(found)
          ? instantFilterOfDays(property, "Between", [days.from, days.to])
          : PropertyType.guards.Date(found)
            ? O.some(
                FilterBehavior.every([FilterBehavior.gte(property, days.from), FilterBehavior.lte(property, days.to)])
              )
            : O.none()
      ),
      O.match({
        // Nothing is both before and after the same day: the range keeps no row.
        onNone: () =>
          A.of(FilterBehavior.every([FilterBehavior.lt(property, days.from), FilterBehavior.gt(property, days.from)])),
        onSome: A.of
      })
    )
  }
)

/**
 * The filter the query's relative ranges keep a row within today, every range but the one on `except` (a facet leaves
 * its own column's range out, as it leaves out its own chips): none when no other range is chosen. It is ANDed on the
 * outside of whatever the query's chips keep, under either join, so the chips' own tree (which the facets read) is
 * never changed by it.
 *
 * @category getters
 */
export const withinFilter: {
  <Row>(
    metadata: Metadata<Row>,
    today: string,
    except: O.Option<PropertyApiName>
  ): (query: TableQuery) => O.Option<FilterModel.ObjectFilter>
  <Row>(
    query: TableQuery,
    metadata: Metadata<Row>,
    today: string,
    except: O.Option<PropertyApiName>
  ): O.Option<FilterModel.ObjectFilter>
} = dual(
  4,
  <Row>(
    query: TableQuery,
    metadata: Metadata<Row>,
    today: string,
    except: O.Option<PropertyApiName>
  ): O.Option<FilterModel.ObjectFilter> => {
    const kept = A.filter(query.within, (found) => !O.contains(except, found.property))
    return A.isReadonlyArrayNonEmpty(kept)
      ? O.some(FilterBehavior.every(A.flatMap(kept, (found) => rangeFilters(metadata, today, found))))
      : O.none()
  }
)

/**
 * A query with each column it keeps within a relative range written into its filter as the days the range covers
 * today: a column of days as on or after the first and on or before the last, a column of instants as the instants of
 * those days in the reader's zone (`instantFilterOfDays`). Each range is ANDed with the filter, whatever its join. A
 * range on a column that is neither (the address's reader refuses one) keeps no row, never every row. The rows and
 * the summary read this; the facets read the chips apart from the ranges (`withinFilter`), since a facet reads the
 * chips' own tree.
 *
 * @category combinators
 */
export const resolveWithin: {
  <Row>(metadata: Metadata<Row>, today: string): (query: TableQuery) => TableQuery
  <Row>(query: TableQuery, metadata: Metadata<Row>, today: string): TableQuery
} = dual(3, <Row>(query: TableQuery, metadata: Metadata<Row>, today: string): TableQuery =>
  O.match(withinFilter(query, metadata, today, O.none()), {
    onNone: () => query,
    onSome: (ranges) =>
      TableQuery.make({
        ...query,
        where: query.where.pipe(O.toArray, A.append(ranges), FilterBehavior.every, O.some),
        within: []
      })
  })
)
