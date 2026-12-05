/**
 * The catalog's value types the table knows: its cost, and its day (through the P1 bridge).
 *
 * @packageDocumentation
 */
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

import { Day } from "../core/Value/Value.model.ts"
import { ValueType, ValueTypes } from "../table/ValueType.ts"

/**
 * The catalog's cost: an exact decimal, matched by its identifier `@inventory/catalog-contract/UnitCost`.
 *
 * @category data
 */
export const unitCostType = ValueType.of(UnitCost, { dataType: "Decimal" })

// This bridge rests on the Day brand in `core/Value/Value.model.ts`, local to the experiment until graduation
// (explorations/data-table/decisions/2026-12-04-the-day-brand-stays-local-until-graduation.md): the catalog's
// IsoDate decodes to midnight UTC on the written day (a `DateTime.Utc`), and the table's Date is the branded Day. So
// the catalog's day is read as a Day here, under IsoDate's own identifier read from its decoded side: a field of
// IsoDate derives as Date, and the table reads each value it holds through this codec. It goes when the brand is in
// @beep/schema. If IsoDate has no identifier, none is invented: the value type stays
// Unidentified, and the test that catalogValueTypes has no problems fails.
const isoDateIdentifier = SchemaAST.resolveIdentifier(SchemaAST.toType(IsoDate.ast))

// The catalog's day as the table's Day: the instant IsoDate decodes to (midnight UTC on the written day) read back as
// the day written, from the instant's UTC parts (`DateTime.formatIsoDateUtc`), never the reader's zone. An instant that
// is not midnight UTC on a day from year 1000 is not read: IsoDate's own check refuses it. It carries IsoDate's
// identifier (the match), so it is not named through the experiment's composer and is not exported as a schema.
const CatalogDay = S.toType(IsoDate).pipe(
  S.decodeTo(
    Day,
    SchemaTransformation.transform({
      decode: DateTime.formatIsoDateUtc,
      encode: (day: string): DateTime.Utc => DateTime.makeUnsafe(`${day}T00:00:00.000Z`)
    })
  ),
  S.annotate({ identifier: isoDateIdentifier })
)

/**
 * A catalog day the row holds, read as the table's `Day`: the day written, or none for an instant that is not midnight
 * UTC on a day. The same reading the adapter applies to every field of IsoDate's identifier ({@link receivedDayType}),
 * for a value read outside a field (a derived property).
 *
 * @example O.map(catalogDayOf(DateTime.makeUnsafe("2024-06-19T00:00:00.000Z")), String) // O.some("2024-06-19")
 * @category converting
 */
export const catalogDayOf: (held: DateTime.Utc) => O.Option<Day> = S.decodeOption(CatalogDay)

/**
 * The catalog's day (`IsoDate`), as the table's `Day`: matched by IsoDate's identifier, each held instant read as the day
 * written ({@link catalogDayOf} is the same reading).
 *
 * @category data
 */
export const receivedDayType = ValueType.reading(CatalogDay, { dataType: "Date" })

/**
 * The value types of the catalog, in one table: what the adapter matches the catalog's fields against.
 *
 * @category data
 */
export const catalogValueTypes = ValueTypes.make([unitCostType, receivedDayType])
