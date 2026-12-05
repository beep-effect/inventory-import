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

import { Drawn } from "./Kit.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"

/**
 * What {@link drawKey} reads of a column: its property and its row-free draw.
 *
 * @category models
 */
export type KeyColumn = Pick<ResolvedColumn<never>, "property" | "drawValue">

/**
 * A group's value drawn as its column's cell draws it: the key read back from the wire into the column's own value,
 * then drawn through the column's chosen format (else its own) with the group's unit, else by its cell, row-free.
 * Not set is `Blank`, which the heading says in words; a key the column cannot read back is a mismatch, never a guess.
 *
 * @category getters
 */
export const drawKey: {
  (key: GroupedValue): (column: KeyColumn) => Drawn
  (column: KeyColumn, key: GroupedValue): Drawn
} = dual(2, (column: KeyColumn, key: GroupedValue): Drawn =>
  GroupedValue.match(key, {
    NotSet: () => Drawn.Blank(),
    Value: ({ value, unit }) =>
      O.match(S.decodeOption(operandCodec(column.property.definition.dataType))(value), {
        onNone: () => Drawn.Mismatch({ expected: column.property.definition.dataType.type }),
        onSome: (decoded) => column.drawValue(decoded, O.none(), unit)
      })
  })
)
