import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { braceExpand } from "minimatch"

import { expand } from "../../src/internal/braceExpansion.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
// literal-case: glob syntax fragments the engine reads as written
const alternatives = S.Literals(["a", "b", "é", "txt", "js"]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((parts) => A.take(parts, 8))
)
describe("brace expansion property floor", () => {
  it.effect.prop(
    "shell parameter groups remain literal while their suffix alternatives expand faithfully",
    [alternatives],
    ([parts]) =>
      Effect.sync(() => {
        const prefix = A.join(
          A.map(parts, (part) => `\u0024{${part}}`),
          ""
        )
        const text = `${prefix}{left,right}`
        const parsed = expand(text)
        assert.deepStrictEqual(parsed, [`${prefix}left`, `${prefix}right`])
        assert.deepStrictEqual(parsed, braceExpand(text))
        assert.deepStrictEqual(
          A.flatMap(parsed, (part) => expand(part)),
          parsed
        )
      }),
    runs
  )
  it.effect.prop(
    "expanded alternatives are stable and serialize to the same expansion",
    [alternatives],
    ([parts]) =>
      Effect.sync(() => {
        const text = `pre{${A.join(parts, ",")},end}post`
        const parsed = expand(text)
        const rendered = `{${A.join(parsed, ",")}}`
        assert.deepStrictEqual(expand(rendered), parsed)
        assert.deepStrictEqual(
          A.flatMap(parsed, (part) => expand(part)),
          parsed
        )
        assert.deepStrictEqual(expand(`{${A.join(expand(rendered), ",")}}`), parsed)
        assert.deepStrictEqual(parsed, braceExpand(text))
        assert.deepStrictEqual(
          parsed,
          A.map(A.isReadonlyArrayEmpty(parts) ? ["", "end"] : [...parts, "end"], (part) => `pre${part}post`)
        )
      }),
    runs
  )
  it.effect.prop(
    "sequence expansion preserves the upstream dialect and fixed-point fidelity",
    [Arbitrary.schema(S.Int), Arbitrary.schema(S.Int)],
    ([a, b]) =>
      Effect.sync(() => {
        const text = `x{${a % 20}..${b % 20}}y`
        const parsed = expand(text)
        assert.deepStrictEqual(parsed, braceExpand(text))
        assert.deepStrictEqual(
          A.flatMap(parsed, (part) => expand(part)),
          parsed
        )
        assert.deepStrictEqual(A.dropRight(expand(`{${A.join(parsed, ",")},sentinel}`), 1), parsed)
      }),
    runs
  )
})
