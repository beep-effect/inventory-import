/**
 * The catalog's value types the table knows: its cost, its day (through the P1 bridge), its category and an item's
 * dimensions.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { CalendarDay } from "@beep/schema/LocalDate"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { UnitCost, costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"
import { readDate, readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
import { unreadWords } from "@inventory/data-table/EditWords.data"
import { ValueType, ValueTypes } from "@inventory/data-table/ValueType.rules"

/**
 * What follows a column's heading when its box holds what a catalog value type's owner cannot read: a cost, a day.
 *
 * @category data
 */
export const catalogUnreadWords = {
  cost: "is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50.",
  day: unreadWords.Day
} as const

/**
 * The catalog's cost: an exact decimal, matched by its identifier `@inventory/catalog-contract/UnitCost`. A box
 * reads it as the import reads a cost, from its digits, with up to four decimals.
 *
 * @category data
 */
export const unitCostType = ValueType.of(UnitCost, { dataType: "Decimal" }).withReading({
  read: readUnitCost,
  show: costDigits,
  unread: (column) => `${column} ${catalogUnreadWords.cost}`
})

// This bridge rests on the day's brand, which `CalendarDay` of @beep/schema carries
// (explorations/data-table/decisions/2026-12-05-the-day-brand-moves-into-beep-schema.md): the catalog's IsoDate decodes
// to midnight UTC on the written day (a `DateTime.Utc`), and the table's Date is the branded CalendarDay. So the
// catalog's day is read as a CalendarDay here, under IsoDate's own identifier read from its decoded side: a field of
// IsoDate derives as Date, and the table reads each value it holds through this codec. It goes when the catalog's day
// fields are named Date value types. If IsoDate has no identifier, none is invented: the value type stays
// Unidentified, and the test that catalogValueTypes has no problems fails.
const isoDateIdentifier = SchemaAST.resolveIdentifier(SchemaAST.toType(IsoDate.ast))

// The catalog's day as the table's CalendarDay: the instant IsoDate decodes to (midnight UTC on the written day) read
// back as the day written, from the instant's UTC parts (`DateTime.formatIsoDateUtc`), never the reader's zone. An
// instant that is not midnight UTC on a day from year 1000 is not read: IsoDate's own check refuses it. It carries
// IsoDate's identifier (the match), so it is not named through the experiment's composer and is not exported as a
// schema.
const CatalogDay = S.toType(IsoDate).pipe(
  S.decodeTo(
    CalendarDay,
    SchemaTransformation.transform({
      decode: DateTime.formatIsoDateUtc,
      encode: (day: string): DateTime.Utc => DateTime.makeUnsafe(`${day}T00:00:00.000Z`)
    })
  ),
  S.annotate({ identifier: isoDateIdentifier })
)

/**
 * A catalog day the row holds, read as the table's `CalendarDay`: the day written, or none for an instant that is not
 * midnight UTC on a day. The same reading the adapter applies to every field of IsoDate's identifier
 * ({@link receivedDayType}), for a value read outside a field (a derived property).
 *
 * @example O.map(catalogDayOf(DateTime.makeUnsafe("2024-06-19T00:00:00.000Z")), String) // O.some("2024-06-19")
 * @category converting
 */
export const catalogDayOf: (held: DateTime.Utc) => O.Option<CalendarDay> = S.decodeOption(CatalogDay)

/**
 * The catalog's day (`IsoDate`), as the table's `CalendarDay`: matched by IsoDate's identifier, each held instant read
 * as the day written ({@link catalogDayOf} is the same reading). A box reads it as the import reads a date: year, month
 * and day.
 *
 * @category data
 */
export const receivedDayType = ValueType.reading(CatalogDay, { dataType: "Date" }).withReading({
  read: (text) => O.flatMap(readDate(text), catalogDayOf),
  show: identity,
  unread: (column) => `${column} ${catalogUnreadWords.day}`
})

/**
 * The catalog's category: one of its fixed codes, matched by its identifier `@inventory/catalog-contract/Category`.
 * Its codes stay the column's options, so a code it does not list is still a mismatch.
 *
 * @category data
 */
export const categoryType = ValueType.of(Category, { dataType: "String" })

/**
 * An item's size, three measurements and their unit, matched by its identifier
 * `@inventory/catalog-contract/Dimensions`.
 *
 * @category data
 */
// An `S.Opaque` class is not a `Schema` of its own class (its rebuild is the inner struct's), so the value type reads
// the struct's decoded shape: three measurements and their unit.
export const dimensionsType = ValueType.of(Dimensions, { dataType: "Struct" })

/**
 * The value types of the catalog, in one table: what the adapter matches the catalog's fields against.
 *
 * @category data
 */
export const catalogValueTypes = ValueTypes.make([unitCostType, receivedDayType, categoryType, dimensionsType])
