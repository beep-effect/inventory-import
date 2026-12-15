import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import {
  MismatchPolicy,
  Tool,
  ToolSource,
  VersionFlag,
  VersionJson,
  VersionNone,
  VersionProbe
} from "@beep/commands/Tool"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const EncodedTool = S.toEncoded(Tool).pipe(withStatics((schema) => ({ is: S.is(schema) })))

describe("Tool schema property floor", () => {
  roundTrips({ name: "ToolSource", schema: ToolSource })
  roundTrips({ name: "MismatchPolicy", schema: MismatchPolicy })
  roundTrips({ name: "VersionFlag", schema: VersionFlag })
  roundTrips({ name: "VersionJson", schema: VersionJson })
  roundTrips({ name: "VersionNone", schema: VersionNone })
  roundTrips({ name: "VersionProbe", schema: VersionProbe })
  roundTrips({ name: "Tool", schema: Tool })
})

describe("Tool constructor defaults", () => {
  it("make and named apply the same defaults with a fresh version probe per call", () => {
    const made = Tool.make({ name: "biome" })
    const named = Tool.named("biome")
    assert.strictEqual(made.name, "biome")
    assert.strictEqual(made.source, ToolSource.Enum.Any)
    assert.strictEqual(made.onMismatch, MismatchPolicy.Enum.PreferLocal)
    assertTrue(S.toEquivalence(VersionProbe)(made.version, VersionFlag.make({ flag: "--version" })))
    assertTrue(S.toEquivalence(Tool)(made, named))
    assert.notStrictEqual(made.version, named.version)
    assert.notStrictEqual(made.version, Tool.make({ name: "biome" }).version)
    assert.notStrictEqual(named.version, Tool.named("biome").version)
  })

  it.effect.prop(
    "make and named preserve every explicit override",
    [Arbitrary.schema(Tool)],
    ([value]) =>
      Effect.sync(() => {
        const made = Tool.make({
          name: value.name,
          version: value.version,
          source: value.source,
          onMismatch: value.onMismatch
        })
        const named = Tool.named(value.name, {
          version: value.version,
          source: value.source,
          onMismatch: value.onMismatch
        })
        assertTrue(S.toEquivalence(Tool)(made, value))
        assertTrue(S.toEquivalence(Tool)(named, value))
        assert.deepStrictEqual(
          made.version,
          value.version,
          "opaque constructors rebuild nested plain data, so the override is carried by value, not by reference"
        )
        assert.deepStrictEqual(named.version, value.version)
      }),
    runs
  )

  it("named treats empty and explicit-undefined overrides as omitted", () => {
    const expected = Tool.make({ name: "biome" })
    const equivalent = S.toEquivalence(Tool)
    assertTrue(equivalent(Tool.named("biome", {}), expected))
    assertTrue(equivalent(Tool.named("biome", undefined), expected))
    assertTrue(
      equivalent(Tool.named("biome", { version: undefined, source: undefined, onMismatch: undefined }), expected)
    )
  })

  it.effect.prop(
    "partial named overrides retain defaults for explicit-undefined fields",
    [Arbitrary.schema(Tool)],
    ([value]) =>
      Effect.sync(() => {
        const equivalent = S.toEquivalence(Tool)
        assertTrue(
          equivalent(
            Tool.named(value.name, { version: value.version, source: undefined, onMismatch: undefined }),
            Tool.make({ name: value.name, version: value.version })
          )
        )
        assertTrue(
          equivalent(
            Tool.named(value.name, { version: undefined, source: value.source, onMismatch: undefined }),
            Tool.make({ name: value.name, source: value.source })
          )
        )
        assertTrue(
          equivalent(
            Tool.named(value.name, { version: undefined, source: undefined, onMismatch: value.onMismatch }),
            Tool.make({ name: value.name, onMismatch: value.onMismatch })
          )
        )
      }),
    runs
  )

  it.effect(
    "constructor defaults keep every decoded and encoded field required",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Tool> {
      const tool = Tool.make({ name: "biome" })
      const encoded = yield* S.encodeEffect(Tool)(tool)
      assertTrue(S.is(Tool)(tool))
      assertTrue(EncodedTool.is(encoded))
      assert.strictEqual(encoded.source, ToolSource.Enum.Any)
      assert.strictEqual(encoded.onMismatch, MismatchPolicy.Enum.PreferLocal)
      const defaultProbe = yield* S.encodeEffect(VersionProbe)(VersionFlag.make({ flag: "--version" }))
      assert.deepStrictEqual(encoded.version, defaultProbe)
      for (const incomplete of [
        { name: encoded.name, source: encoded.source, onMismatch: encoded.onMismatch },
        { name: encoded.name, version: encoded.version, onMismatch: encoded.onMismatch },
        { name: encoded.name, version: encoded.version, source: encoded.source },
        { name: encoded.name, version: undefined, source: encoded.source, onMismatch: encoded.onMismatch },
        { name: encoded.name, version: encoded.version, source: undefined, onMismatch: encoded.onMismatch },
        { name: encoded.name, version: encoded.version, source: encoded.source, onMismatch: undefined }
      ]) {
        assertFalse(EncodedTool.is(incomplete))
        const error = yield* Effect.flip(S.decodeUnknownEffect(Tool)(incomplete))
        assertInstanceOf(error, S.SchemaError)
      }
    })
  )
})
