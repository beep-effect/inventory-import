/**
 * Every stored column must be reachable through its row codec under its stored name.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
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

it.each(R.keys(catalogRows))("%s has the encoded fields of its row in every case", (name) => {
  const schema: S.Top = catalogRows[name]
  const ast = S.toEncoded(schema).ast
  const columns = A.sort(
    A.map(getTableConfig(catalogTables[name]).columns, (column) => column.name),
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
  assertTrue(S.is(S.toEncoded(schema))(catalogFixtures[name]))
})
