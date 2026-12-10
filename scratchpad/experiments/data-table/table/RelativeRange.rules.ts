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
import * as Struct from "effect/Struct"

import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyType } from "@beep/table-schema/Property"
import type { RelativeRange, WithinRange } from "@beep/table-schema/RelativeRange"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { betweenInstants, instantsOfDays } from "./DayOnInstant.rules.ts"
import type { Metadata } from "./Metadata.ts"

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

// Each quick choice counts today. This month and This year include their entire calendar periods.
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
 * @category rules
 */
export const daysOf: {
  (today: string): (range: RelativeRange) => RangeDays
  (range: RelativeRange, today: string): RangeDays
} = dual(2, (range: RelativeRange, today: string): RangeDays => rangeDays[range](dayAt(today)))

// The filter of one column kept within its range today.
const rangeFilter: {
  (today: string, { property, range }: WithinRange): <Row>(metadata: Metadata<Row>) => FilterModel.ObjectFilter
  <Row>(metadata: Metadata<Row>, today: string, { property, range }: WithinRange): FilterModel.ObjectFilter
} = dual(
  3,
  <Row>(metadata: Metadata<Row>, today: string, { property, range }: WithinRange): FilterModel.ObjectFilter => {
    const days = daysOf(range, today)
    const type = O.map(
      A.findFirst(metadata.ordered, (reader) => reader.name === property),
      (reader) => reader.definition.dataType
    )
    // Nothing is both before and after the same day: an unsupported range keeps no row.
    const impossible = () =>
      FilterBehavior.every([FilterBehavior.lt(property, days.from), FilterBehavior.gt(property, days.from)])
    return O.match(type, {
      onNone: impossible,
      onSome: (found) =>
        PropertyType.matchOrElse(
          found,
          {
            Date: () =>
              FilterBehavior.every([FilterBehavior.gte(property, days.from), FilterBehavior.lte(property, days.to)]),
            Timestamp: () =>
              O.match(instantsOfDays(days.from, days.to), {
                onNone: impossible,
                onSome: (span) => betweenInstants(property, span)
              })
          },
          impossible
        )
    })
  }
)

/**
 * The filter the query's relative ranges keep a row within today, every range but the one on `except` (a facet leaves
 * its own column's range out, as it leaves out its own chips): none when no other range is chosen. It is ANDed on the
 * outside of whatever the query's chips keep, under either join, so the chips' own tree (which the facets read) is
 * never changed by it.
 *
 * @category rules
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
      ? O.some(FilterBehavior.every(A.map(kept, (found) => rangeFilter(metadata, today, found))))
      : O.none()
  }
)

/**
 * A query with each column it keeps within a relative range written into its filter as the days the range covers
 * today: a column of days as on or after the first and on or before the last, a column of instants as the instants of
 * those days in the reader's zone (`instantsOfDays`). Each range is ANDed with the filter, whatever its join. A
 * range on a column that is neither (the address's reader refuses one) keeps no row, never every row. The rows and
 * the summary read this; the facets read the chips apart from the ranges (`withinFilter`), since a facet reads the
 * chips' own tree.
 *
 * @category rules
 */
export const resolveWithin: {
  <Row>(metadata: Metadata<Row>, today: string): (query: TableQuery) => TableQuery
  <Row>(query: TableQuery, metadata: Metadata<Row>, today: string): TableQuery
} = dual(3, <Row>(query: TableQuery, metadata: Metadata<Row>, today: string): TableQuery =>
  O.match(withinFilter(query, metadata, today, O.none()), {
    onNone: () => query,
    onSome: (ranges) =>
      TableQuery.make(
        Struct.assign(query, {
          where: query.where.pipe(O.toArray, A.append(ranges), FilterBehavior.every, O.some),
          within: []
        })
      )
  })
)
