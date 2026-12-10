import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Markdown } from "@beep/markdown/Markdown"

import { fcRuns } from "../../support/fcRuns.ts"
import { withoutPositions } from "../../support/stripPositions.ts"

const runs = { arbitrary: fcRuns(100) }
// literal-case: CommonMark, GFM, and mdast specification spellings
const words = S.Array(S.Literals(["alpha", "beta", "gamma", "delta", "é", "世界"])).pipe(
  Arbitrary.schema,
  Arbitrary.map((items) => `word ${A.join(items, " ")}`)
)

// literal-case: CommonMark, GFM, and mdast specification spellings
const styles = Arbitrary.schema(S.Literals(["plain", "*emphasis*", "**strong**"]))
const sourceOf = (text: string, style: string) => `${text} ${style}\nnext line\n`

describe("paragraph parser properties", () => {
  it.effect.prop(
    "parse/stringify preserves all semantic fields and stabilizes",
    [words, styles],
    Effect.fnUntraced(function* ([text, style]) {
      const source = sourceOf(text, style)
      const parsed = yield* Markdown.parse(source)
      const serialized = yield* Markdown.stringify(parsed)
      const reparsed = yield* Markdown.parse(serialized)
      assert.deepStrictEqual(
        withoutPositions(reparsed),
        withoutPositions(parsed),
        "positions refer to different byte strings after canonical serialization; every other mdast field must survive"
      )
      const stringify1 = yield* Markdown.stringify(reparsed)
      assert.strictEqual(stringify1, serialized)
    }),
    runs
  )
})
