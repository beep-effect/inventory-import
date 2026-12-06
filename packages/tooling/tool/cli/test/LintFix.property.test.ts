/**
 * The schemas of what lint:fix's safe fixes did generate only valid values (schema-first SF-7).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { LintLawFixed, SafeFixFile, SafeFixesRun } from "../src/commands/Lint/LintFix.schema.ts"

describe("the schemas of lint:fix's safe fixes", () => {
  it("generate only valid files, laws and runs", () => {
    new TestSchema.Asserts(SafeFixFile).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LintLawFixed).arbitrary().verifyGeneration()
    new TestSchema.Asserts(SafeFixesRun).arbitrary().verifyGeneration()
  })
})
