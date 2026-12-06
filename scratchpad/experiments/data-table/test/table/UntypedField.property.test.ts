import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { UntypedField, UntypedReason } from "../../table/UntypedField.schema.ts"

it.each([
  ["UntypedField", UntypedField],
  ["UntypedReason", UntypedReason],
  ["UntypedReason.UnknownDeclaration", UntypedReason.cases.UnknownDeclaration],
  ["UntypedReason.MixedUnion", UntypedReason.cases.MixedUnion],
  ["UntypedReason.SymbolKey", UntypedReason.cases.SymbolKey],
  ["UntypedReason.NotAName", UntypedReason.cases.NotAName],
  ["UntypedReason.ValueTypeDisagrees", UntypedReason.cases.ValueTypeDisagrees],
  ["UntypedReason.NotAPrimaryKey", UntypedReason.cases.NotAPrimaryKey]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})
