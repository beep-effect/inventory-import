/**
 * Every exported schema, and the machine's state, generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as CsvFacade from "@beep/csv/Csv"
import * as Diagnostics from "@beep/csv/CsvDiagnostic"
import * as Errors from "@beep/csv/CsvError"
import * as Options from "@beep/csv/CsvOptions"
import * as Position from "@beep/csv/CsvPosition"
import * as Read from "@beep/csv/CsvRead"
import * as Table from "@beep/csv/CsvTable"
import { formulaSchemas } from "../src/internal/formula.ts"
import { headerSchemas } from "../src/internal/header.ts"
import { readSchemas } from "../src/internal/read.ts"
import * as Machine from "../src/internal/machine.ts"

const runs = { arbitrary: { runs: 50 } }
const exportsByName: Readonly<Record<string, unknown>> = {
  ...CsvFacade,
  ...Diagnostics,
  ...Errors,
  ...Options,
  ...Position,
  ...Read,
  ...Table,
  ...formulaSchemas,
  ...headerSchemas,
  ...readSchemas,
  ...Machine
}
const schemas = R.filter(exportsByName, S.isSchema)

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
})

describe("finished cells", () => {
  it.prop(
    "keep one quotation flag with each cell in state and emitted records",
    [Arbitrary.schema(Machine.MachineState), Arbitrary.schema(Machine.RawRecord)],
    ([state, record]) => {
      for (const cells of [state.cells, record.cells]) {
        expect(A.every(cells, (cell) => P.isString(cell.text) && P.isBoolean(cell.quoted))).toBe(true)
      }
    },
    runs
  )
})
