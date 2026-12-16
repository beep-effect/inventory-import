import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { CompilerOptions } from "@beep/tsconfig/CompilerOptions"
import { PortableTsconfig, PortableTsconfigOptions } from "@beep/tsconfig/PortableTsconfig"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("PortableTsconfig property floor", () => {
  roundTrips({ name: "PortableTsconfig", schema: PortableTsconfig })
  roundTrips({ name: "PortableTsconfigOptions", schema: PortableTsconfigOptions })
})

it.effect.prop(
  "portable projection is stable, forces virtual-environment flags and drops machine paths",
  [Arbitrary.schema(CompilerOptions)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const portable = PortableTsconfig.make(value, { includeTypes: true })
    assert.deepStrictEqual(PortableTsconfig.make(portable.compilerOptions, { includeTypes: true }), portable)
    assertTrue(PortableTsconfig.is(portable))
    const encoded = yield* S.encodeEffect(PortableTsconfig)(portable)
    assert.deepStrictEqual(encoded, portable)
    const value2 = yield* S.decodeEffect(PortableTsconfig)(encoded)
    assert.deepStrictEqual(value2, portable)
    assert.strictEqual(portable.compilerOptions.noEmit, true)
    assert.strictEqual(portable.compilerOptions.composite, false)
    assert.isFalse("typeRoots" in portable.compilerOptions)
    assert.isFalse("outDir" in portable.compilerOptions)
    assert.deepStrictEqual(portable.compilerOptions.types, value.types)
  }),
  runs
)

it.effect.prop(
  "schema-generated portable configs obey the flags and remain unchanged by projection",
  [Arbitrary.schema(PortableTsconfig)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    assert.strictEqual(value.compilerOptions.noEmit, true)
    assert.strictEqual(value.compilerOptions.composite, false)
    assert.isFalse("typeRoots" in value.compilerOptions)
    assert.isFalse("outDir" in value.compilerOptions)
    assert.deepStrictEqual(PortableTsconfig.make(value.compilerOptions, { includeTypes: true }), value)
    const value3 = yield* S.encodeEffect(PortableTsconfig)(value)
    assert.deepStrictEqual(value3, value)
  }),
  runs
)
