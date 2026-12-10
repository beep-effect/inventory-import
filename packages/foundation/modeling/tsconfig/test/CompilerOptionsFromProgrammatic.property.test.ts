import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { CompilerOptionsFromProgrammatic, ProgrammaticRecord } from "@beep/tsconfig/CompilerOptionsFromProgrammatic"
import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("CompilerOptionsFromProgrammatic property floor", () => {
  roundTrips({ name: "ProgrammaticRecord", schema: ProgrammaticRecord })
})

it.effect.prop(
  "numeric codec preserves compiler semantics, including enum aliases",
  [Arbitrary.schema(CompilerOptionsFromProgrammatic)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(CompilerOptionsFromProgrammatic)(value)
    const decoded = yield* S.decodeEffect(CompilerOptionsFromProgrammatic)(encoded)
    assert.deepStrictEqual(
      TsEnumCodec.encodeCompilerOptions(decoded),
      TsEnumCodec.encodeCompilerOptions(value),
      "es6/es2015 and node/node10 have the same numeric meaning"
    )
    const value2 = yield* S.encodeEffect(CompilerOptionsFromProgrammatic)(decoded)
    assert.deepStrictEqual(value2, encoded)
  }),
  runs
)
