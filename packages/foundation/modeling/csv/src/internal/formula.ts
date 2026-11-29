/**
 * The text recognized by the writer's formula guard.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $CsvId } from "./identity.ts"

const $I = $CsvId.create("CsvOptions")

/** Cell text that a spreadsheet would interpret as a formula. */
const CsvFormulaCell = S.String.check(S.isPattern(/^[=+\-@\t\r]/)).pipe(
  S.brand("CsvFormulaCell"),
  $I.annoteSchema("CsvFormulaCell", { description: "Cell text starting with a spreadsheet formula prefix" })
)
/** Schema used by the formula guard. */
export const formulaSchemas = { CsvFormulaCell }
