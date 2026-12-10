/**
 * A group's heading, pure: the value its rows hold drawn as the column's cell draws it, with no row (decision
 * exact-groups-nested-with-subtotals: a group "shows the value as its cell would").
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { GroupedValue } from "@beep/table-schema/Group"
import { operandCodec } from "@beep/table-schema/PropertyBehavior"

import type { ReaderSettings } from "./Formatted.rules.ts"
import { Drawn } from "./Kit.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"

/**
 * What {@link drawKey} reads of a column: its property and its row-free draw.
 *
 * @category models
 */
export type KeyColumn = Pick<ResolvedColumn<never>, "property" | "drawValue">

/**
 * A group's value drawn as its column's cell draws it, for a reader at a moment: the key read back from the wire into
 * the column's own value, then drawn through the column's chosen format (else its own) with the group's unit, else by
 * its cell, row-free. Not set is `Blank`, which the heading says in words; a key the column cannot read back is a
 * mismatch, never a guess.
 *
 * @category getters
 */
export const drawKey: {
  /**
   * Data-last: the group's key and the reader's settings first, for a pipe from the column.
   *
   * **Example** (Not set is blank)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { readerSettings } from "@inventory/data-table/Formatted.rules"
   * import { drawKey } from "@inventory/data-table/GroupHeading.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * pipe(column, drawKey(GroupedValue.cases.NotSet.make({}), reading))._tag // => "Blank"
   * ```
   */
  (key: GroupedValue, reading: ReaderSettings): (column: KeyColumn) => Drawn
  /**
   * Data-first: the column, the group's key and the reader's settings.
   *
   * **Example** (A key the column cannot read back is a mismatch)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { readerSettings } from "@inventory/data-table/Formatted.rules"
   * import { drawKey } from "@inventory/data-table/GroupHeading.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const reading = readerSettings(DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"), readerTags.english)
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * drawKey(column, GroupedValue.cases.Value.make({ value: "twelve", unit: O.none() }), reading)._tag // => "Mismatch"
   * ```
   */
  (column: KeyColumn, key: GroupedValue, reading: ReaderSettings): Drawn
} = dual(3, (column: KeyColumn, key: GroupedValue, reading: ReaderSettings): Drawn =>
  GroupedValue.match(key, {
    NotSet: () => Drawn.Blank(),
    Value: ({ value, unit }) =>
      O.match(S.decodeOption(operandCodec(column.property.definition.dataType))(value), {
        onNone: () => Drawn.Mismatch({ expected: column.property.definition.dataType.type }),
        onSome: (decoded) => column.drawValue(decoded, O.none(), unit, reading)
      })
  })
)
