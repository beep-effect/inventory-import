/**
 * Properties of expansion: the options and the error round-trip, and expansion returns exactly the compiled pattern's
 * files, sorted, in either calling form.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"

import { GlobPattern, GlobPatternError, GlobPatternOptions } from "@beep/glob/GlobPattern"
import { CompileAndExpandOptions, GlobExpansionError, compileAndExpand } from "@beep/walker/Expand"

import { descendErrorSample } from "./support/arbitraries.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { platform } from "./support/fixtures.ts"

const runs = { arbitrary: fcRuns(100) }
const expansionErrorSample = GlobExpansionError.mapFields((fields) => ({
  ...fields,
  cause: S.Union([GlobPatternError, descendErrorSample])
}))

it.effect.prop(
  "CompileAndExpandOptions: decode(encode(x)) equals x and decoding never fails",
  [Arbitrary.schema(CompileAndExpandOptions)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(CompileAndExpandOptions)(value)
    const decoded = yield* S.decodeEffect(CompileAndExpandOptions)(encoded)
    assertTrue(S.toEquivalence(CompileAndExpandOptions)(decoded, value))
    const value1 = yield* S.encodeEffect(CompileAndExpandOptions)(decoded)
    assert.deepStrictEqual(value1, encoded)
  }),
  runs
)

it.effect.prop(
  "GlobExpansionError: decode(encode(x)) preserves the cause, stage and message",
  [Arbitrary.schema(expansionErrorSample)],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, S.SchemaError> {
    const value = GlobExpansionError.make(sample)
    const encoded = yield* GlobExpansionError.encodeEffect(value)
    const decoded = yield* GlobExpansionError.decodeEffect(encoded)
    assertTrue(GlobExpansionError.equivalence(decoded, value))
    assert.strictEqual(decoded.stage, value.stage)
    assert.strictEqual(decoded.message, value.message)
    const value2 = yield* GlobExpansionError.encodeEffect(decoded)
    assert.deepStrictEqual(value2, encoded)
  }),
  runs
)

it.layer(
  platform({
    "/repo/z.ts": "",
    "/repo/a.txt": "",
    "/repo/src/b.ts": "",
    "/repo/src/a.ts": "",
    "/repo/src/.hidden.ts": "",
    "/repo/empty/placeholder.txt": ""
  }),
  { timeout: "10 seconds" }
)("compiled expansion fidelity", (it) => {
  it.effect.prop(
    "expansion returns exactly the compiled pattern's file membership in sorted cwd-relative order",
    [
      // literal-case: glob pattern sources, read as the glob syntax spells them
      Arbitrary.schema(S.Literals(["**/*.ts", "*.ts", "src/*.ts", "!**/*.ts", "src/**", "missing/*.ts"])),
      Arbitrary.schema(S.Boolean)
    ],
    Effect.fnUntraced(function* ([source, dot]): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
      const glob = GlobPatternOptions.make({ dot })
      const pattern = yield* GlobPattern.compile(source, glob)
      const files = ["z.ts", "a.txt", "src/b.ts", "src/a.ts", "src/.hidden.ts", "empty/placeholder.txt"]
      const expected = A.sort(
        A.filter(files, (file) => pattern.matches(file)),
        Order.String
      )
      const actual = yield* compileAndExpand(source, { cwd: "/repo", glob })
      assert.deepStrictEqual(actual, expected)
      const value3 = yield* compileAndExpand({ cwd: "/repo", glob })(source)
      assert.deepStrictEqual(value3, actual)
    }),
    runs
  )
})
