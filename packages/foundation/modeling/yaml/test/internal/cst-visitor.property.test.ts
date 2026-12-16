import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"
import { YamlFormat } from "@beep/yaml/YamlFormat"

import { CstVisitorEvent, cstEvents } from "../../src/internal/cstVisitor.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
// literal-case: YAML source text the generator writes, read by the parser as written
const Word = S.Array(S.Literals(["a", "b", "c", "0", "1", " ", "#", ":", "'", "é"]))
const words = Word.pipe(S.Array, Arbitrary.schema)
const projection = (text: string) =>
  A.map(A.filter([...cstEvents(text)], CstVisitorEvent.guards.CstScalarEvent), (event) => event.source)

describe("CST visitor property floor", () => {
  it.effect.prop(
    "formatting is idempotent and preserves raw quoted scalar events and comments",
    [words],
    ([samples]) =>
      Effect.sync(() => {
        const quoted = A.map(samples, (chars) => `'${Str.replaceAll("'", "''")(A.join(chars, ""))}'`)
        const source = `[ ${A.join(quoted, " , ")} ] # retained\n`
        const formatted = YamlFormat.formatToString(source)
        assert.strictEqual(YamlFormat.formatToString(formatted), formatted)
        assert.deepStrictEqual(projection(source), quoted)
        assert.deepStrictEqual(projection(formatted), quoted)
        assert.deepStrictEqual(
          A.map(A.filter([...cstEvents(formatted)], CstVisitorEvent.guards.CstCommentEvent), (event) => event.source),
          ["# retained"]
        )
      }),
    runs
  )

  it.effect.prop(
    "parse/stringify fidelity preserves the sequence scalar events and decoded values",
    [words],
    Effect.fnUntraced(function* ([samples]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const values = A.map(samples, (chars) => A.join(chars, ""))
      const source = yield* Yaml.stringify(values)
      const parsed = yield* Yaml.parse(source)
      const rendered = yield* Yaml.stringify(parsed)
      const parsed1 = yield* Yaml.parse(rendered)
      assert.deepStrictEqual(parsed1, parsed)
      assert.deepStrictEqual(parsed, values)
      assert.deepStrictEqual(projection(rendered), projection(source))
      assert.deepStrictEqual([...cstEvents(rendered)], [...cstEvents(source)])
    }),
    runs
  )
  it.effect.prop(
    "multiline block and flow values keep every raw fragment in value position",
    [
      // literal-case: YAML source text the generator writes, read by the parser as written
      S.Literals(["one", "two", "three"]).pipe(Arbitrary.schema),
      // literal-case: YAML source text the generator writes, read by the parser as written
      S.Literals(["four", "five", "six"]).pipe(Arbitrary.schema)
    ],
    ([head, tail]) =>
      Effect.sync(() => {
        for (const source of [`a: ${head}\n ${tail}\nb: 2\n`, `{a: ${head}\n ${tail}, b: 2}`]) {
          const events = [...cstEvents(source)]
          assert.deepStrictEqual(
            A.map(A.filter(events, CstVisitorEvent.guards.CstKeyEvent), (event) => event.source),
            ["a", "b"]
          )
          assert.deepStrictEqual(
            A.map(A.filter(events, CstVisitorEvent.guards.CstValueEvent), (event) => event.source),
            [head, tail, "2"]
          )
        }
      }),
    runs
  )
})
