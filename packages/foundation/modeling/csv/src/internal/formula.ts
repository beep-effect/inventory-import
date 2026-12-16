/**
 * The text recognized by the writer's formula guard.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/** Cell text that a spreadsheet would interpret as a formula. */
const CsvFormulaCell = S.String.check(S.isPattern(/^[=+\-@\t\r]/)).pipe(
  S.brand("CsvFormulaCell"),
  $I.annotate("CsvFormulaCell", { description: "Cell text starting with a spreadsheet formula prefix" })
)
/**
 * Schema used by the formula guard.
 *
 * @category constants
 */
export const formulaSchemas = { CsvFormulaCell }
