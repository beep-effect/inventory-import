/**
 * How a file's cells are read generates only values it accepts.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { FileReading } from "@beep/locale/FileLocale"

describe("FileReading generates only valid values", () => {
  it("FileReading generates only valid values", () => {
    new TestSchema.Asserts(FileReading).arbitrary().verifyGeneration()
  })
})
