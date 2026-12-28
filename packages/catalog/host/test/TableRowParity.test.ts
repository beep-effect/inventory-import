/**
 * Every stored column must be reachable through its row codec under its stored name.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import { getTableConfig } from "drizzle-orm/sqlite-core"

import { catalogRows } from "../src/internal/catalogRows.ts"
import { catalogFixtures, catalogTables } from "./support/catalogTables.ts"

it("gives every declared table a row schema", () => {
  expect(A.sort(R.keys(catalogRows), Str.Order)).toEqual(A.sort(R.keys(catalogTables), Str.Order))
})

const assertRowParity: {
  (name: keyof typeof catalogRows): (fixture: unknown) => void
  (fixture: unknown, name: keyof typeof catalogRows): void
} = dual(2, (fixture: unknown, name: keyof typeof catalogRows): void => {
  const schema: S.Top = catalogRows[name]
  const ast = S.toEncoded(schema).ast
  const tableColumns = getTableConfig(catalogTables[name]).columns
  const columns = A.sort(
    A.map(tableColumns, (column) => column.name),
    Str.Order
  )
  for (const member of SchemaAST.isUnion(ast) ? ast.types : [ast]) {
    expect(
      SchemaAST.isObjects(member) &&
        A.sort(
          A.map(member.propertySignatures, (p) => String(p.name)),
          Str.Order
        )
    ).toEqual(columns)
  }
  const location = `catalogFixtures.${name} in packages/catalog/host/test/support/catalogTables.ts`
  for (const column of tableColumns) {
    const edit = column.notNull
      ? `Add ${column.name} to ${location} with its expected stored value.`
      : `Add ${column.name}: null to ${location} for an absent value, or use its expected stored value.`
    expect(fixture, edit).toHaveProperty([column.name])
  }
  assertTrue(S.is(S.toEncoded(schema))(fixture), `Use the encoded ${name} row values in ${location}.`)
})

it.each(R.keys(catalogRows))("%s has the encoded fields of its row in every case", (name) => {
  assertRowParity(catalogFixtures[name], name)
})

it("names the missing nullable column and the fixture to edit", () => {
  const assertConfirmParity = assertRowParity("importBatchRow")
  const withoutOperator = R.remove(catalogFixtures.importBatchRow, "confirmedOperator")
  expect(() => assertConfirmParity(withoutOperator)).toThrow(
    "Add confirmedOperator: null to catalogFixtures.importBatchRow in packages/catalog/host/test/support/catalogTables.ts for an absent value"
  )
})
