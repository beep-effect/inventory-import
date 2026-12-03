import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { catalogRows } from "../src/internal/catalogRows.ts"
import { catalogFixtures as rows } from "./support/catalogTables.ts"

const confirmCounts = { created: 0, updated: 1, already: 2, notImported: 3 }
const takeBack = { takeBackId: "undo", takeBackChange: 1, takenBackAt: rows.importBatchRow.confirmedAt }
const takeBackCounts = { removed: 0, restored: 1, kept: 2 }

it.each([
  [{}, true],
  [confirmCounts, true],
  [takeBack, true],
  [{ ...takeBack, ...takeBackCounts, ...confirmCounts }, true],
  [{ takenBackById: "mem_marcus" }, true],
  [{ takenBackByName: "Editor" }, true],
  [{ ...confirmCounts, created: null }, false],
  [{ ...confirmCounts, updated: null }, false],
  [{ ...confirmCounts, already: null }, false],
  [{ ...confirmCounts, notImported: null }, false],
  [{ ...takeBack, takeBackId: null }, false],
  [{ ...takeBack, takenBackAt: null }, false],
  [{ ...takeBack, takeBackChange: null }, false],
  [takeBackCounts, false],
  [{ ...takeBack, ...takeBackCounts, removed: null }, false],
  [{ ...takeBack, ...takeBackCounts, restored: null }, false],
  [{ ...takeBack, ...takeBackCounts, kept: null }, false]
] as const)("reads a batch with %j as valid = %s", (fields, valid) => {
  expect(O.isSome(S.decodeOption(catalogRows.importBatchRow)({ ...rows.importBatchRow, ...fields }))).toBe(valid)
})

it.each([
  [{ rowNumber: 1, part: 0 }, true],
  [{ rowNumber: 0 }, false],
  [{ part: -1 }, false],
  [{ field: "not-a-field" }, false],
  [{ field: "sku" }, false],
  [{ how: "AcceptedProposal" }, false]
] as const)("reads a change with %j as valid = %s", (fields, valid) => {
  expect(O.isSome(S.decodeUnknownOption(catalogRows.importChangeRow)({ ...rows.importChangeRow, ...fields }))).toBe(
    valid
  )
})

it.effect.each([
  { list: "sets", piece: '[{"rowId":"row-1","json":"{}"}]' },
  { list: "keys", piece: '["key"]' },
  { list: "clears", piece: '["row-1"]' },
  { list: "suggestions", piece: '["suggestion"]' },
  { list: "items", piece: '[{"id":"7c13a2c8-b43c-4cea-b100-b7b6713a90b3","revision":1}]' },
  { list: "created", piece: '[{"rowNumber":1,"part":0}]' }
] as const)(
  "reads a $list piece using its writer's codec",
  Effect.fnUntraced(function* ({ list, piece }): Effect.fn.Return<void, S.SchemaError> {
    const stored = { ...rows.importWriteList, list, piece }
    const value = yield* S.decodeEffect(catalogRows.importWriteList)(stored)
    yield* new TestSchema.Asserts(catalogRows.importWriteList).encoding().succeedEffect(value, stored)
    assertNone(S.decodeOption(catalogRows.importWriteList)({ ...stored, piece: "[false]" }))
  })
)

it("describes every stored key on both kinds of plan piece", () => {
  for (const member of R.values(catalogRows.confirmPlanPiece.cases)) {
    for (const field of R.values<string, S.Top>(member.fields)) {
      expect(S.resolveAnnotationsKey(field)?.description).toBeTruthy()
    }
  }
})

it("names the entity identified by each projection marker", () => {
  const description = S.resolveAnnotationsKey(catalogRows.projectionMarker.fields.importId)?.description
  expect(description).toBe("Item key for ItemRows, import ID for DraftRows and ImportBatches")
})
