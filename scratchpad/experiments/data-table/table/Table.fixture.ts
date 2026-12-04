/**
 * What the table's tests and its type-level attacks share: a row as a catalog would own it, a floor of plain function
 * cells that return text, and two value types refined by their owners.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { $ScratchpadId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Day } from "../core/Value/Value.model.ts"
import { Day as DaySchema } from "../core/Value/Value.model.ts"
import type { CellProps } from "./Kit.ts"
import { Kit } from "./Kit.ts"
import { ValueType } from "./ValueType.ts"

const $I = $ScratchpadId.create("experiments/data-table/table/Table.fixture")

/**
 * A stock code: branded, and named by the identity composer, so the adapter finds it by identity.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const Sku = S.String.check(S.isPattern(/^[A-Z]{3}-[0-9]{4}$/)).pipe(
  S.brand("Sku"),
  $I.annoteSchema("Sku", { description: "Three capitals, a hyphen, four digits" })
)

/**
 * Runtime type of {@link Sku}.
 *
 * @category fixtures
 * @since 0.0.0
 */
export type Sku = typeof Sku.Type

/**
 * Money as whole cents, owned by its package: a named value type on `Integer`.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const Cents = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  S.brand("Cents"),
  $I.annoteSchema("Cents", { description: "A sum of money in whole US cents" })
)

/**
 * Runtime type of {@link Cents}.
 *
 * @category fixtures
 * @since 0.0.0
 */
export type Cents = typeof Cents.Type

const Category = LiteralKit(["RawMaterials", "Components", "FinishedGoods", "Packaging", "Supplies"]).pipe(
  $I.annoteSchema("Category", { description: "What kind of item it is" })
)

// literal-case: units of measure are UN/ECE codes, written as the standard writes them
const Uom = LiteralKit(["EA", "BX", "KG", "M", "L"]).pipe(
  $I.annoteSchema("Uom", { description: "The unit an item is counted in" })
)

class Active extends S.Opaque<Active, { readonly brand: unique symbol }>()(
  S.Struct({ _tag: S.tag("Active"), since: DaySchema }).pipe($I.annoteSchema("Active", { description: "Stocked" }))
) {}

class Retired extends S.Opaque<Retired, { readonly brand: unique symbol }>()(
  S.Struct({ _tag: S.tag("Retired"), reason: S.String }).pipe(
    $I.annoteSchema("Retired", { description: "Not stocked" })
  )
) {}

/**
 * The row: an Opaque class over a struct, as the catalog writes its rows.
 *
 * @category fixtures
 * @since 0.0.0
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
    firstReceivedOn: DaySchema.pipe(S.annotateKey({ description: "The day it first came in" }), S.OptionFromOptionalKey),
    stocking: S.Union([Active, Retired]).pipe(S.annotateKey({ description: "Whether it is stocked" }))
  }).pipe($I.annoteSchema("ItemRow", { description: "An item as a list shows it" }))
) {}

/**
 * A text cell.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const Text = (props: CellProps<string>) => props.value

/**
 * A whole-number cell.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const Whole = (props: CellProps<number>) => props.value.toFixed(0)

const Real = (props: CellProps<number>) => props.value.toString()
const Big = (props: CellProps<bigint>) => props.value.toString()
const Decimal = (props: CellProps<BigDecimal.BigDecimal>) => BigDecimal.format(props.value)
const OnDay = (props: CellProps<Day>) => props.value
const Instant = (props: CellProps<DateTime.Utc>) => DateTime.formatIso(props.value)
const YesNo = (props: CellProps<boolean>) => (props.value ? "Yes" : "No")
const List = (props: CellProps<ReadonlyArray<unknown>>) => props.value.length
const Fields = (props: CellProps<{ readonly [field: string]: unknown }>) => props.property.name

const numeric = { filters: ["Range", "Blank"], metrics: ["Sum", "Avg", "Min", "Max"], groupings: ["Exact"] } as const

/**
 * The floor: one entry per data type, each a plain function cell that returns text.
 *
 * @category fixtures
 * @since 0.0.0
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
 * @since 0.0.0
 */
export const testFloor = Kit.byDataType(floor)

/**
 * Cents, as its owner names it.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const CentsType = ValueType.of(Cents, { dataType: "Integer" })

/**
 * The stock code, as its owner names it.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const SkuType = ValueType.of(Sku, { dataType: "String" })

/**
 * A cell of cents: it receives `Cents`, not `number`.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const Money = (props: CellProps<Cents>) => `$${(props.value / 100).toFixed(2)}`

/**
 * The floor refined by the two value types: Cents with its own entry, Sku made known only.
 *
 * @category fixtures
 * @since 0.0.0
 */
export const catalogKit = Kit.byValueType(testFloor, [
  Kit.valueType(CentsType, { cell: Money, filters: ["Range"], metrics: ["Sum", "Avg"], groupings: [] }),
  Kit.valueType(SkuType)
])
