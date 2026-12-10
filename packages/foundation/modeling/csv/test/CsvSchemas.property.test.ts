/**
 * Every exported schema, and the machine's state, generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import * as CsvFacade from "@beep/csv/Csv"
import * as Diagnostics from "@beep/csv/CsvDiagnostic"
import * as Errors from "@beep/csv/CsvError"
import * as Options from "@beep/csv/CsvOptions"
import * as Position from "@beep/csv/CsvPosition"
import * as Read from "@beep/csv/CsvRead"
import * as Table from "@beep/csv/CsvTable"

import { formulaSchemas } from "../src/internal/formula.ts"
import { headerSchemas } from "../src/internal/header.ts"
import * as Machine from "../src/internal/machine.ts"
import { readSchemas } from "../src/internal/read.ts"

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
        assertTrue(S.is(schema)(value))
      },
      runs
    )
  }
})

describe("CsvFinding", () => {
  it.effect(
    "holds the warning and the fatal kinds in one union, and describes each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = new TestSchema.Asserts(Diagnostics.CsvFinding)
      yield* codec
        .decoding()
        .succeedEffect({ kind: "InvalidUtf8", byteOffset: 3 }, Diagnostics.InvalidUtf8.make({ byteOffset: 3 }))
      yield* codec
        .decoding()
        .succeedEffect({ kind: "EmptyHeader", field: 1 }, Diagnostics.EmptyHeader.make({ field: 1 }))
      expect(Diagnostics.describeFinding(Diagnostics.EmptyHeader.make({ field: 1 }))).toBe("heading 2 is empty")
    })
  )
})

// Each finding the reader emits only in one shape: a value of any other shape decoded before, and is refused now.
describe("a finding the reader never emits is refused", () => {
  const at = { offset: 0, length: 1, line: 0, character: 0 }
  const width = S.Int.check(S.isBetween({ minimum: 0, maximum: 1_000 }))

  it.prop(
    "MixedTerminators with the same ending twice, or the end of the input as either",
    [Arbitrary.schema(Position.CsvRecordEnd), Arbitrary.schema(Position.CsvRecordEnd)],
    ([first, other]) => {
      const sameOrEnd = first === other || first === "EndOfInput" || other === "EndOfInput"
      expect(
        O.isNone(Diagnostics.MixedTerminators.decodeUnknownOption({ kind: "MixedTerminators", at, first, other }))
      ).toBe(sameOrEnd)
    },
    runs
  )

  it.prop(
    "RaggedRecord of width 0, or of the first record's own width",
    [Arbitrary.schema(width), Arbitrary.schema(width)],
    ([expected, actual]) => {
      const impossible = expected === 0 || actual === 0 || expected === actual
      expect(
        O.isNone(Diagnostics.RaggedRecord.decodeOption({ kind: "RaggedRecord", at, record: 1, expected, actual }))
      ).toBe(impossible)
    },
    runs
  )

  it.prop(
    "TooManyBytes at or under its cap",
    [Arbitrary.schema(width), Arbitrary.schema(width)],
    ([maximum, actual]) => {
      const finding = {
        kind: "TooManyBytes",
        maximum: ByteSize.bytes(BigInt(maximum)),
        actual: ByteSize.bytes(BigInt(actual))
      }
      expect(O.isNone(Diagnostics.TooManyBytes.decodeUnknownOption(finding))).toBe(actual <= maximum)
    },
    runs
  )

  it.prop(
    "DuplicateHeader with an empty name, or first seen at or after its own field",
    [Arbitrary.schema(width), Arbitrary.schema(width), Arbitrary.schema(S.String.check(S.isMaxLength(3)))],
    ([field, firstField, name]) => {
      const impossible = Str.isEmpty(name) || firstField >= field
      expect(
        O.isNone(Diagnostics.DuplicateHeader.decodeOption({ kind: "DuplicateHeader", field, firstField, name }))
      ).toBe(impossible)
    },
    runs
  )
})
