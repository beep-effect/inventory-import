/**
 * What holds for any rows grouped by any two levels: the counts add up to the rows at every level, each row is in
 * exactly one leaf, the rows of a leaf keep the order they were given in, and Not set comes last.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"

import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import { $I } from "../../internal/identity.ts"
import type { LevelReader } from "../../table/Group.rules.ts"
import { groupTree } from "../../table/Group.rules.ts"
import { GroupedValue } from "../../table/Group.ts"
import type { GroupNode } from "../../table/Totals.ts"

interface Row {
  readonly id: string
  readonly size: O.Option<number>
  readonly unit: O.Option<string>
  readonly colour: O.Option<string>
}

class SampleGroupRow extends S.Opaque<SampleGroupRow, { readonly brand: unique symbol }>()(
  S.Struct({
    size: S.UndefinedOr(S.Int.check(S.isGreaterThanOrEqualTo(0), S.isLessThanOrEqualTo(4))),
    unit: S.UndefinedOr(Uom.pick(["EA", "BX"])),
    colour: S.UndefinedOr(S.Literals(["Red", "Blue", "Green"]))
  }).pipe($I.annotate("SampleGroupRow", { description: "Generated values and units for table groups" }))
) {}

const SampleRows = S.Array(SampleGroupRow)

const rowsOf = (drawn: ReadonlyArray<Pick<SampleGroupRow, "size" | "unit" | "colour">>): ReadonlyArray<Row> =>
  A.map(drawn, (row, at) => ({
    id: `r${at}`,
    size: O.fromUndefinedOr(row.size),
    unit: O.fromUndefinedOr(row.unit),
    colour: O.fromUndefinedOr(row.colour)
  }))

const level: {
  (
    valueOf: (row: Row) => O.Option<unknown>,
    order: Order.Order<unknown>,
    unitOf: (row: Row) => O.Option<string>
  ): (property: string) => LevelReader<Row>
  (
    property: string,
    valueOf: (row: Row) => O.Option<unknown>,
    order: Order.Order<unknown>,
    unitOf: (row: Row) => O.Option<string>
  ): LevelReader<Row>
} = dual(
  4,
  (
    property: string,
    valueOf: (row: Row) => O.Option<unknown>,
    order: Order.Order<unknown>,
    unitOf: (row: Row) => O.Option<string>
  ): LevelReader<Row> => ({
    property: PropertyApiName.make(property),
    valueOf,
    unitOf,
    equals: (self, that) => self === that,
    order,
    encode: (value) =>
      O.some(
        GroupedValue.cases.Value.make({ value: typeof value === "number" ? value : String(value), unit: O.none() })
      )
  })
)

// The test's own values are of one type a level.
const sizeLevel = level(
  "size",
  (row) => row.size,
  Order.mapInput(Num.Order, Number),
  (row) => row.unit
)
const colourLevel = level(
  "colour",
  (row) => row.colour,
  Order.mapInput(Str.Order, String),
  () => O.none()
)

const tree = (rows: ReadonlyArray<Row>) =>
  Result.getOrThrow(
    groupTree(
      rows,
      [sizeLevel, colourLevel],
      () => Result.succeed([]),
      (row) => row.id
    )
  )

const leaves = (groups: ReadonlyArray<GroupNode>): ReadonlyArray<GroupNode> =>
  A.flatMap(groups, (group) => (A.isReadonlyArrayNonEmpty(group.groups) ? leaves(group.groups) : [group]))

const countOf = (groups: ReadonlyArray<GroupNode>) => A.reduce(groups, 0, (sum, group) => sum + group.count)

describe("the groups of any rows by two levels", () => {
  it.prop("adds the counts up to the rows at every level", [SampleRows], ([drawn]) => {
    const rows = rowsOf(drawn)
    const groups = tree(rows)
    expect(countOf(groups)).toBe(rows.length)
    for (const group of groups) {
      expect(countOf(group.groups)).toBe(group.count)
    }
  })

  it.prop("puts each row in exactly one leaf, in the order it was given", [SampleRows], ([drawn]) => {
    const rows = rowsOf(drawn)
    const placed = A.flatMap(leaves(tree(rows)), (group) => group.rows)
    expect(A.sort(placed, Str.Order)).toEqual(
      A.sort(
        A.map(rows, (row) => row.id),
        Str.Order
      )
    )
    for (const group of leaves(tree(rows))) {
      const at = A.map(group.rows, (id) => Number(Str.slice(1)(id)))
      expect(at).toEqual(A.sort(at, Num.Order))
    }
  })

  it.prop("puts Not set last at every level, and keys a value in each unit apart", [SampleRows], ([drawn]) => {
    const rows = rowsOf(drawn)
    const groups = tree(rows)
    const notSetLast = (level: ReadonlyArray<GroupNode>) =>
      A.every(A.dropRight(level, 1), (group) => !GroupedValue.guards.NotSet(group.key))
    expect(notSetLast(groups)).toBe(true)
    for (const group of groups) expect(notSetLast(group.groups)).toBe(true)
    const kinds = A.dedupe(
      A.getSomes(
        A.map(rows, (row) =>
          O.map(row.size, (size) =>
            O.match(row.unit, { onNone: () => `${size}/`, onSome: (unit) => `${size}/${unit}` })
          )
        )
      )
    )
    expect(A.filter(groups, (group) => GroupedValue.guards.Value(group.key)).length).toBe(kinds.length)
  })
})
