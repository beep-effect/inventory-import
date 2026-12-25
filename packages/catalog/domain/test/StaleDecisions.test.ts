/**
 * Decisions gone stale: made on one matching of the columns, and a field they rest on matched to another column since.
 * The accepts row by row, then any matches with decisions made on any of them, against a reading of the columns alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { sameColumn } from "@inventory/catalog-domain/Import/Rematch.rules"
import { readAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"

import { headings, matchings, named, none, own, ownRows, read, reviewed, to } from "./matchedColumns.ts"

describe("accepts made before their field's column was matched again", () => {
  // The unit matched at 1, the cost at 2.
  const columnsAt = matchings(reviewed, [
    [to("uom", "Pack unit")],
    [to("uom", "Pack unit"), to("unitCost", "Net cost")]
  ])
  const set = {
    "row-55": { accepted: ["unitCost", "uom"], edits: { name: "Steel Tube 1in" } },
    "row-18": { reverted: ["name"] }
  }

  it("are taken out and named; the rest of the decision, and every other row, is in force", () => {
    const found = read({ columnsAt, own: ownRows(set, 1) })
    expect(named(found)).toEqual([["row-55", "unitCost", "Accept", 2, none]])
    expect(found.reads).toEqual({
      "row-55": RowDecision.fromFlags({ accepted: ["uom"], edits: { name: "Steel Tube 1in" } }),
      "row-18": RowDecision.fromFlags({ reverted: ["name"] })
    })
  })

  it("are in force when the row was decided on the matching that has the match, or a later one", () => {
    expect(read({ columnsAt, own: ownRows(set, 2) }).takenBack).toEqual([])
  })

  it("names every accept of every field matched since, on a row decided before any match", () => {
    expect(named(read({ columnsAt, own: ownRows(set, 0) }))).toEqual([
      ["row-55", "uom", "Accept", 1, none],
      ["row-55", "unitCost", "Accept", 2, none]
    ])
  })

  it("are judged row by row: an older row never makes a newer row's accept stale", () => {
    const found = read({
      columnsAt,
      own: {
        ...ownRows({ "row-55": { accepted: ["unitCost"] } }, 2),
        ...ownRows({ "row-9": { accepted: ["unitCost"] } }, 1)
      }
    })
    expect(named(found)).toEqual([["row-9", "unitCost", "Accept", 2, none]])
  })

  it("are stale too when their field only moved off its column (another field took it), with no pick of its own", () => {
    const found = read({
      columnsAt: matchings(reviewed, [[to("name", "uom")]]),
      own: ownRows(
        {
          "row-55": { accepted: ["uom"] },
          "row-6": { reverted: ["uom"] },
          "row-2": { accepted: ["tags"] }
        },
        0
      )
    })
    expect(named(found)).toEqual([
      ["row-55", "uom", "Accept", 1, none],
      ["row-6", "uom", "Undo", 1, none]
    ])
  })
})

/** The parts of a decision that rest on one field alone, with the field: the SKU for a keep of one of two. */
const partKinds = [
  { kind: "Twin", field: "sku", flags: { kept: true } },
  { kind: "Accept", field: "uom", flags: { accepted: ["uom"] } },
  { kind: "Accept", field: "unitCost", flags: { accepted: ["unitCost"] } },
  { kind: "Undo", field: "uom", flags: { reverted: ["uom"] } },
  { kind: "Undo", field: "name", flags: { reverted: ["name"] } }
] as const
class Pick extends S.Opaque<Pick, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: These are field keys as they appear in the stored record.
    field: S.Literals(["sku", "name", "uom", "unitCost", "quantityOnHand"]).pipe(
      S.annotateKey({ description: "The field matched" })
    ),
    column: S.Int.check(S.isBetween({ minimum: 0, maximum: headings.length - 1 })).pipe(
      S.annotateKey({ description: "The column it is matched to" })
    )
  }).annotate({ description: "One match of a field to a column" })
) {}
class Decided extends S.Opaque<Decided, { readonly brand: unique symbol }>()(
  S.Struct({
    madeOn: S.Int.check(S.isBetween({ minimum: 0, maximum: 6 })).pipe(
      S.annotateKey({ description: "The matching it is made on; past the last one, the last" })
    ),
    part: S.Int.check(S.isBetween({ minimum: 0, maximum: partKinds.length - 1 })).pipe(
      S.annotateKey({ description: "Which of the parts it makes" })
    )
  }).annotate({ description: "One row's decision, made on one of the matchings" })
) {}

describe("any matches, and decisions made on any of them", () => {
  it.prop(
    "each part is taken once, by the first match after it that changed the column of the field it rests on, or never",
    [
      Arbitrary.schema(S.Array(Pick).check(S.isMaxLength(6))),
      Arbitrary.schema(S.Array(Decided).check(S.isMaxLength(5)))
    ],
    ([picks, decided]) => {
      const columnsAt = matchings(
        reviewed,
        A.map(picks, (_, index) =>
          A.map(A.take(picks, index + 1), ({ field, column }) =>
            MappingChoice.make({ field, column: O.some(column), by: "Person", at: 0 })
          )
        )
      )
      const rows = A.map(decided, ({ madeOn, part }, index) => ({
        rowId: `row-${index + 2}`,
        madeOn: Math.min(madeOn, picks.length),
        part: O.getOrThrow(A.get(partKinds, part))
      }))
      const columnOf: {
        (field: Field): (matching: number) => O.Option<number>
        (matching: number, field: Field): O.Option<number>
      } = dual(2, (matching: number, field: Field): O.Option<number> =>
        readAt(columnsAt, { matching, columnCount: headings.length })(field)
      )
      const expected = A.flatMap(rows, ({ rowId, madeOn, part }) =>
        A.map(
          A.take(
            A.filter(
              A.drop(columnsAt, madeOn + 1),
              ({ matching }) => !sameColumn(columnOf(matching - 1, part.field), columnOf(matching, part.field))
            ),
            1
          ),
          ({ matching }) => `${matching}:${rowId}:${part.field}:${part.kind}`
        )
      )
      const found = read({
        columnsAt,
        own: R.fromIterableWith(rows, ({ rowId, madeOn, part }) => [rowId, own(madeOn, part.flags)] as const)
      })
      const keys = A.map(found.takenBack, (part) => `${part.matching}:${part.rowId}:${part.field}:${part.kind}`)
      expect(A.sort(keys, Order.String)).toEqual(A.sort(expected, Order.String))
    },
    { arbitrary: { runs: 200 } }
  )
})
