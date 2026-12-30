/**
 * A file's columns are picked on a device before there is an import to pick them in. What the device shows after the
 * picks must be what the import holds once each of them was sent to it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { matchRecorded } from "@inventory/catalog-domain/Delivery/ChoiceCommand.rules"
import { columnPick, columnsAfter } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText, columnRead } from "@inventory/catalog-domain/Import/values/FieldColumns.value"

import { tableOf } from "./support.ts"

const { rows: _, ...header } = tableOf({ fileName: "items.csv", lines: [{ sku: "SKU-1", name: "Oak" }] })
const head = StagedHead.make(header)
const importId = ImportId.make("00000000-0000-4000-8000-000000000001")

type ColumnPicked = Pick<MappingChoice, "field" | "column">

const PickedColumns = S.Array(
  S.Tuple([Field, S.OptionFromNullOr(S.Int.check(S.isBetween({ minimum: 0, maximum: head.columns.length })))])
).check(S.isMaxLength(12))

/** The import after one command, as the model records it: nothing where the columns read that way already. */
const sentTo = Effect.fnUntraced(function* (input: {
  readonly at: MatchingColumns
  readonly pick: ColumnPicked
}): Effect.fn.Return<MatchingColumns, S.SchemaError> {
  const { at, pick } = input
  const command = yield* columnPick({ importId, opening: 0, at, head, ...pick, step: O.none() })
  const same = yield* ColumnsText.encodeEffect(at.columns)
  if (command.columns === same) return at
  const columns = yield* ColumnsText.decodeEffect(command.columns)
  return MatchingColumns.make({ matching: at.matching + 1, change: 0, columns })
})

describe("columns picked before a file is shared", () => {
  // Breaks when the device works out its columns by a rule of its own.
  it.effect.prop(
    "read on the device as in the import that was sent each pick",
    [Arbitrary.schema(PickedColumns)],
    Effect.fnUntraced(function* ([picked]): Effect.fn.Return<void, S.SchemaError> {
      const picks = A.map(picked, ([field, column]): ColumnPicked => ({ field, column }))
      const [staged] = columnsAfter({ head, picks: [] })
      const held = yield* Effect.reduce(
        picks,
        () => staged,
        (at, pick) => sentTo({ at, pick })
      )
      expect(A.lastNonEmpty(columnsAfter({ head, picks }))).toEqual(held)
    }),
    { arbitrary: { runs: 200 } }
  )

  // Breaks when a column picked back to its heading's keeps a claim the import does not hold.
  it("gives a column to the last field it was picked for, after a pick away and back", () => {
    const picks: ReadonlyArray<ColumnPicked> = [
      { field: "name", column: O.none() },
      { field: "name", column: O.some(1) },
      { field: "description", column: O.some(1) }
    ]
    const { columns } = A.lastNonEmpty(columnsAfter({ head, picks }))
    const columnCount = head.columns.length
    expect(columnRead(columns, { field: "description", columnCount })).toEqual(O.some(1))
    expect(columnRead(columns, { field: "name", columnCount })).toEqual(O.none())
  })
})

describe("the answer to an accepted match", () => {
  // Breaks when another person's later match is taken for this one, or an unchanged pick is given a change.
  it.effect(
    "names the change of its own matching, and 0 when nothing was recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const [staged] = columnsAfter({ head, picks: [] })
      const pick = { importId, opening: 0, at: staged, head, field: "name", column: O.none(), step: O.none() } as const
      const command = yield* columnPick(pick)
      const columns = yield* ColumnsText.decodeEffect(command.columns)
      const recorded = MatchingColumns.make({ matching: 1, change: 6, columns })
      const later = MatchingColumns.make({ matching: 2, change: 9, columns: staged.columns })
      const answerIn = (columnsAt: ReadonlyArray<MatchingColumns>) => matchRecorded({ read: { columnsAt }, command })
      const answers = yield* Effect.all(
        [
          answerIn([staged, recorded, later]),
          answerIn([staged]),
          answerIn([staged, MatchingColumns.make(Struct.assign(later, { matching: 1 }))])
        ],
        { concurrency: 1 }
      )
      expect(answers).toEqual(A.map([6, 0, 0], (change) => SendAnswer.cases.Recorded.make({ change })))
    })
  )
})
