import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { zipManifest } from "../../src/internal/archiveCommands.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const pathsWithoutLineBreaks = S.String.pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((files) => A.map(files, (file) => Str.replaceAll(/[\r\n]/g, "_")(file)))
)
// A manifest back into its paths: one per line, the last line ended too.
const parse = (text: string): ReadonlyArray<string> =>
  Str.isEmpty(text) ? [] : pipe(text, Str.slice(0, -1), Str.split("\n"))
it.effect.prop(
  "zip manifest formatting is idempotent through parsing and preserves every representable path byte and order",
  [pathsWithoutLineBreaks],
  Effect.fnUntraced(function* ([files]): Effect.fn.Return<void> {
    const text = zipManifest(files)
    assert.deepStrictEqual(parse(text), files, "empty paths survive as blank lines")
    assert.strictEqual(zipManifest(parse(text)), text)
    assert.deepStrictEqual(parse(zipManifest(parse(text))), parse(text))
  }),
  runs
)
