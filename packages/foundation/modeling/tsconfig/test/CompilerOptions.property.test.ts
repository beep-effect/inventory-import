import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import {
  CompilerOptions,
  Jsx,
  Lib,
  Module,
  ModuleDetection,
  ModuleResolution,
  NewLine,
  Target
} from "@beep/tsconfig/CompilerOptions"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const decodeUppercase = S.decodeEffect(S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toUpperCase())))

describe("CompilerOptions property floor", () => {
  roundTrips({ name: "Target", schema: Target })
  roundTrips({ name: "Module", schema: Module })
  roundTrips({ name: "ModuleResolution", schema: ModuleResolution })
  roundTrips({ name: "Jsx", schema: Jsx })
  roundTrips({ name: "NewLine", schema: NewLine })
  roundTrips({ name: "ModuleDetection", schema: ModuleDetection })
  roundTrips({ name: "Lib", schema: Lib })
  roundTrips({ name: "CompilerOptions", schema: CompilerOptions })
})

it.effect.prop(
  "README fidelity: case-varying targets canonicalize while unknown options survive",
  [Arbitrary.schema(Target), Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([target, extension]): Effect.fn.Return<void, S.SchemaError> {
    const upperTarget = yield* decodeUppercase(target)
    const decoded = yield* S.decodeEffect(CompilerOptions)({
      target: upperTarget,
      futureOption: extension
    })
    const encoded = yield* S.encodeEffect(CompilerOptions)(decoded)
    assert.strictEqual(encoded.target, target)
    assert.deepStrictEqual(encoded["futureOption"], extension)
    const value2 = yield* S.decodeEffect(CompilerOptions)(encoded)
    assert.deepStrictEqual(value2, decoded)
  }),
  runs
)
