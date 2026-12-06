/**
 * A group's heading, pure: the value its rows hold drawn as the column's cell draws it, with no row (decision
 * exact-groups-nested-with-subtotals: a group "shows the value as its cell would").
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { GroupedValue } from "@beep/table-schema/Group"
import { operandCodec } from "@beep/table-schema/PropertyBehavior"

import { Drawn } from "./Kit.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"

/**
 * What {@link drawKey} reads of a column: its property and its row-free draw.
 *
 * @category models
 */
export type KeyColumn = Pick<ResolvedColumn<never>, "property" | "drawValue">

/**
 * A group's value drawn as its column's cell draws it, at a moment: the key read back from the wire into the column's
 * own value, then drawn through the column's chosen format (else its own) with the group's unit, else by its cell,
 * row-free. Not set is `Blank`, which the heading says in words; a key the column cannot read back is a mismatch, never
 * a guess.
 *
 * @category getters
 */
export const drawKey: {
  /**
   * Data-last: the group's key and the moment first, for a pipe from the column.
   *
   * **Example** (Not set is blank)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { drawKey } from "@inventory/data-table/GroupHeading.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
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
   * pipe(column, drawKey(GroupedValue.cases.NotSet.make({}), now))._tag // => "Blank"
   * ```
   */
  (key: GroupedValue, now: DateTime.Utc): (column: KeyColumn) => Drawn
  /**
   * Data-first: the column, the group's key and the moment.
   *
   * **Example** (A key the column cannot read back is a mismatch)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { GroupedValue } from "@beep/table-schema/Group"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { drawKey } from "@inventory/data-table/GroupHeading.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   *
   * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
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
   * drawKey(column, GroupedValue.cases.Value.make({ value: "twelve", unit: O.none() }), now)._tag // => "Mismatch"
   * ```
   */
  (column: KeyColumn, key: GroupedValue, now: DateTime.Utc): Drawn
} = dual(3, (column: KeyColumn, key: GroupedValue, now: DateTime.Utc): Drawn =>
  GroupedValue.match(key, {
    NotSet: () => Drawn.Blank(),
    Value: ({ value, unit }) =>
      O.match(S.decodeOption(operandCodec(column.property.definition.dataType))(value), {
        onNone: () => Drawn.Mismatch({ expected: column.property.definition.dataType.type }),
        onSome: (decoded) => column.drawValue(decoded, O.none(), unit, now)
      })
  })
)
