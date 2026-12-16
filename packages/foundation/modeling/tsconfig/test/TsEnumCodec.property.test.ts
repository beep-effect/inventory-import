import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { CompilerOptions } from "@beep/tsconfig/CompilerOptions"
import { ProgrammaticCompilerOptions, TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("TsEnumCodec property floor", () => {
  roundTrips({ name: "ProgrammaticCompilerOptions", schema: ProgrammaticCompilerOptions })
})

it.effect.prop(
  "compiler enum conversion preserves numeric semantics and stabilizes",
  [Arbitrary.schema(CompilerOptions)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = TsEnumCodec.encodeCompilerOptions(value)
    const decoded = yield* S.decodeEffect(CompilerOptions)(TsEnumCodec.decodeCompilerOptions(encoded))
    assert.deepStrictEqual(TsEnumCodec.encodeCompilerOptions(decoded), encoded)
    assert.deepStrictEqual(TsEnumCodec.decodeCompilerOptions(TsEnumCodec.encodeCompilerOptions(decoded)), decoded)
  }),
  runs
)

it.effect.prop(
  "library file rendering parses back to the normalized reference and stabilizes",
  [Arbitrary.schema(S.String)],
  ([value]) =>
    Effect.sync(() => {
      const parsed = TsEnumCodec.normalizeLibReference(value)
      const formatted = `lib.${parsed}.d.ts`
      assert.strictEqual(TsEnumCodec.normalizeLibReference(formatted), parsed)
      assert.strictEqual(`lib.${TsEnumCodec.normalizeLibReference(formatted)}.d.ts`, formatted)
    }),
  runs
)
