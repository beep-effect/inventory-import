/**
 * What the table's tests and its type-level attacks share: a row as a catalog would own it, a floor of plain function
 * cells that return text, and two value types refined by their owners.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { CalendarDay } from "@beep/schema/LocalDate"

import type { CellProps } from "@inventory/data-table/Kit.rules"
import { Kit } from "@inventory/data-table/Kit.rules"
import { ValueType } from "@inventory/data-table/ValueType.rules"

import { $I } from "../src/internal/identity.ts"

/**
 * Three capitals, a hyphen, four digits
 *
 * **Details**
 *
 * The identity composer names this branded stock code so the adapter can find it by identity.
 *
 * @see {@link Sku.Encoded} for the sku supplied as a string
 * @category fixtures
 */
export const Sku = S.String.check(S.isPattern(/^[A-Z]{3}-[0-9]{4}$/)).pipe(
  S.brand("Sku"),
  $I.annotate("Sku", { description: "Three capitals, a hyphen, four digits" })
)

/**
 * Runtime type of {@link Sku}.
 *
 * @category fixtures
 */
export type Sku = typeof Sku.Type

/**
 * Companion namespace for {@link Sku}.
 *
 * @category fixtures
 */
export declare namespace Sku {
  /**
   * Encoded form of {@link Sku}.
   *
   * @see {@link Sku} for the schema that checks the sku supplied as a string
   * @category fixtures
   */
  export type Encoded = string
}

/**
 * A sum of money in whole US cents
 *
 * **Details**
 *
 * The package defines this value on top of `Integer`.
 *
 * @see {@link Cents.Encoded} for the cents supplied as a number
 * @category fixtures
 */
export const Cents = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  S.brand("Cents"),
  $I.annotate("Cents", { description: "A sum of money in whole US cents" })
)

/**
 * Runtime type of {@link Cents}.
 *
 * @category fixtures
 */
export type Cents = typeof Cents.Type

/**
 * Companion namespace for {@link Cents}.
 *
 * @category fixtures
 */
export declare namespace Cents {
  /**
   * Encoded form of {@link Cents}.
   *
   * @see {@link Cents} for the schema that checks the cents supplied as a number
   * @category fixtures
   */
  export type Encoded = number
}

const Category = LiteralKit(["RawMaterials", "Components", "FinishedGoods", "Packaging", "Supplies"]).pipe(
  $I.annotate("Category", { description: "What kind of item it is" })
)

// literal-case: units of measure are UN/ECE codes, written as the standard writes them
const Uom = LiteralKit(["EA", "BX", "KG", "M", "L"]).pipe(
  $I.annotate("Uom", { description: "The unit an item is counted in" })
)

class Active extends S.Opaque<Active, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Active", { since: CalendarDay }).pipe($I.annotate("Active", { description: "Stocked" }))
) {}

/**
 * Not stocked
 *
 * **Details**
 *
 * The row records why stocking ended.
 *
 * @see {@link Retired.Encoded} for the `Retired` record
 * @category fixtures
 */
export class Retired extends S.Opaque<Retired, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Retired", { reason: S.String }).pipe($I.annotate("Retired", { description: "Not stocked" }))
) {}

/**
 * Companion namespace for {@link Retired}.
 *
 * @category fixtures
 */
export declare namespace Retired {
  /**
   * Encoded form of {@link Retired}.
   *
   * @see {@link Retired} for the schema that checks the `_tag` and `reason` fields
   * @category fixtures
   */
  export interface Encoded {
    readonly _tag: "Retired"
    readonly reason: string
  }
}

/**
 * An item as a list shows it
 *
 * **Details**
 *
 * The fixture mirrors the opaque struct used by the catalog.
 *
 * @see {@link ItemRow.Encoded} for the row fields including `id` and `stocking`
 * @category fixtures
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The item's id" })),
    sku: Sku.pipe(S.annotateKey({ description: "The item's stock code" })),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The item's name" })),
    category: Category.pipe(S.annotateKey({ description: "What kind of item it is" })),
    uom: Uom.pipe(S.annotateKey({ description: "The unit it is counted in" })),
    quantityOnHand: S.Int.pipe(S.annotateKey({ description: "How many are in stock" })),
    unitCost: Cents.pipe(S.annotateKey({ description: "What one costs, in cents" })),
    updatedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it last changed" })),
    reorderPoint: S.Int.pipe(S.annotateKey({ description: "Order more below this" }), S.optionalKey),
    firstReceivedOn: CalendarDay.pipe(
      S.annotateKey({ description: "The day it first came in" }),
      S.OptionFromOptionalKey
    ),
    stocking: S.Union([Active, Retired]).pipe(S.annotateKey({ description: "Whether it is stocked" }))
  }).pipe($I.annotate("ItemRow", { description: "An item as a list shows it" }))
) {}

/**
 * Companion namespace for {@link ItemRow}.
 *
 * @category fixtures
 */
export declare namespace ItemRow {
  /**
   * Encoded form of {@link ItemRow}.
   *
   * @see {@link ItemRow} for the schema that checks fields such as `id` and `sku`
   * @category fixtures
   */
  export interface Encoded {
    readonly id: string
    readonly sku: Sku.Encoded
    readonly name: string
    readonly category: "RawMaterials" | "Components" | "FinishedGoods" | "Packaging" | "Supplies"
    readonly uom: "EA" | "BX" | "KG" | "M" | "L"
    readonly quantityOnHand: number
    readonly unitCost: Cents.Encoded
    readonly updatedAt: string
    readonly reorderPoint?: number
    readonly firstReceivedOn?: string
    readonly stocking:
      | { readonly _tag: "Active"; readonly since: string }
      | { readonly _tag: "Retired"; readonly reason: string }
  }
}

/**
 * A text cell.
 *
 * @category fixtures
 */
export const Text = (props: CellProps<string>) => props.value

/**
 * A whole-number cell.
 *
 * @category fixtures
 */
export const Whole = (props: CellProps<number>) => props.value.toFixed(0)

const Real = (props: CellProps<number>) => props.value.toString()
const Big = (props: CellProps<bigint>) => props.value.toString()
const Decimal = (props: CellProps<BigDecimal.BigDecimal>) => BigDecimal.format(props.value)
const OnDay = (props: CellProps<CalendarDay>) => props.value
const Instant = (props: CellProps<DateTime.Utc>) => DateTime.formatIso(props.value)
const YesNo = (props: CellProps<boolean>) => (props.value ? "Yes" : "No")
const List = (props: CellProps<ReadonlyArray<unknown>>) => props.value.length
const Fields = (props: CellProps<R.ReadonlyRecord<string, unknown>>) => props.property.name

const numeric = { filters: ["Range", "Blank"], metrics: ["Sum", "Avg", "Min", "Max"], groupings: ["Exact"] } as const

/**
 * The floor: one entry per data type, each a plain function cell that returns text.
 *
 * @category fixtures
 */
export const floor = {
  Boolean: { cell: YesNo, filters: ["Toggle"], metrics: [], groupings: ["Exact"] },
  Byte: { cell: Whole, ...numeric },
  Short: { cell: Whole, ...numeric },
  Integer: { cell: Whole, ...numeric },
  Long: { cell: Big, ...numeric },
  Float: { cell: Real, ...numeric },
  Double: { cell: Real, ...numeric },
  Decimal: { cell: Decimal, ...numeric },
  String: { cell: Text, filters: ["Facet", "Blank"], metrics: ["ExactDistinct"], groupings: ["Exact"] },
  Date: { cell: OnDay, filters: ["DateRange"], metrics: ["Min", "Max"], groupings: ["Exact"] },
  Timestamp: { cell: Instant, filters: ["DateRange"], metrics: ["Min", "Max"], groupings: [] },
  Array: { cell: List, filters: ["Blank", "Contains"], metrics: [], groupings: [] },
  Struct: { cell: Fields, filters: ["Blank"], metrics: [], groupings: [] }
} as const

/**
 * The floor kit.
 *
 * @category fixtures
 */
export const testFloor = Kit.byDataType(floor)

/**
 * Cents, as its owner names it.
 *
 * @category fixtures
 */
export const CentsType = ValueType.of(Cents, { dataType: "Integer" })

/**
 * The stock code, as its owner names it.
 *
 * @category fixtures
 */
export const SkuType = ValueType.of(Sku, { dataType: "String" })

/**
 * A cell of cents: it receives `Cents`, not `number`.
 *
 * @category fixtures
 */
export const Money = (props: CellProps<Cents>) => `$${(props.value / 100).toFixed(2)}`

/**
 * The floor refined by the two value types: Cents with its own entry, Sku made known only.
 *
 * @category fixtures
 */
export const catalogKit = Kit.byValueType(testFloor, [
  Kit.valueType(CentsType, { cell: Money, filters: ["Range"], metrics: ["Sum", "Avg"], groupings: [] }),
  Kit.valueType(SkuType)
])
