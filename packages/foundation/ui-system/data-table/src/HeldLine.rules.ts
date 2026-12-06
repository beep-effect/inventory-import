/**
 * What a held table draws in order: each shown column in its place (a column of the row, or one the screen draws),
 * and each line of its body (a group's row, or a row).
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"

import type { GroupPath } from "@beep/table-schema/Group"
import type { ColumnPin } from "@beep/table-schema/TableView"
import type { GroupNode } from "@beep/table-schema/Totals"

import type { DisplayColumn } from "./HeldTable.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"

export type HeldSlot<Row> = Data.TaggedEnum<{
  /** A column of the row: as the table defines it (`own`), and in the format the view chose (`column`). */
  readonly Property: {
    readonly id: string
    readonly width: number
    readonly pin: ColumnPin
    readonly own: ResolvedColumn<Row>
    readonly column: ResolvedColumn<Row>
  }
  /** A column the screen draws, no property of the row. */
  readonly Display: {
    readonly id: string
    readonly width: number
    readonly pin: ColumnPin
    readonly display: DisplayColumn<Row>
  }
}>

interface HeldSlotDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: HeldSlot<this["A"]>
}

/**
 * A shown column in its place: a column of the row, or one the screen draws (display only). Made and read only in
 * memory, and generic in the row its column draws, so a tagged enum rather than a schema union.
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const HeldSlot = Data.taggedEnum<HeldSlotDefinition>()

export type HeldEntry<Row> = Data.TaggedEnum<{
  /** A group's row: the group, the path the view names it by, how deep it is, and whether it is open. */
  readonly Group: {
    readonly node: GroupNode
    readonly path: GroupPath
    readonly depth: number
    readonly open: boolean
  }
  /** One row of the list. */
  readonly Row: { readonly row: Row }
}>

interface HeldEntryDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: HeldEntry<this["A"]>
}

/**
 * A line of a held table's body: a group's row, or a row. Made and read only in memory, and generic in the row, so a
 * tagged enum rather than a schema union.
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const HeldEntry = Data.taggedEnum<HeldEntryDefinition>()
