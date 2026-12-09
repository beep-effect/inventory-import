import { assert, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { parse } from "yaml"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import type { BlockFoldedLayout } from "../../src/internal/fold.ts"
import {
  foldRenderedScalar,
  foldScalarLine,
  renderBlockFolded,
  renderBlockLiteral,
  renderSingleQuotedMultiline
} from "../../src/internal/fold.ts"
import { fcRuns } from "../support/fcRuns.ts"

const blockRenders: ReadonlyArray<(s: string, layout: BlockFoldedLayout) => O.Option<string>> = [
  renderBlockLiteral,
  renderBlockFolded
]

const runs = { arbitrary: fcRuns(100) }
// literal-case: YAML source text the generator writes, read by the parser as written
const words = S.Literals(["alpha", "beta", "gamma", "delta", "\tbeta", "alpha\t beta", "gamma \tdelta"]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((parts) => `word ${A.join(parts, " ")} end`)
)
// literal-case: YAML source text the generator writes, read by the parser as written
const blockValue = S.Literals(["alpha", "beta gamma", "'quote'", "é", " more", "\tmore", ""]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map(A.join("\n"))
)
// literal-case: YAML source text the generator writes, read by the parser as written
const quotedValue = S.Literals(["alpha", "beta gamma", "'quote'", "é", ""]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map(A.join("\n"))
)
const width = Arbitrary.schema(S.Literals([8, 12, 20, 40]))

it.effect.prop(
  "logical-line folding preserves the scalar and stabilizes after parse and re-render",
  [words, width],
  Effect.fnUntraced(function* ([value, columns]): Effect.fn.Return<
    void,
    YamlParseError | YamlStringifyError | S.SchemaError
  > {
    const rendered = foldScalarLine(value, "  ", columns, 0)
    assert.strictEqual(foldScalarLine(rendered, "  ", columns, 0), rendered)
    const parsed = yield* Yaml.parse(`${rendered}\n`)
    assert.strictEqual(parsed, value)
    assert.strictEqual(parse(`${rendered}\n`), value)
    const string = yield* S.decodeUnknownEffect(S.String)(parsed)
    assert.strictEqual(foldScalarLine(string, "  ", columns, 0), rendered)
    const stringify5 = yield* Yaml.stringify(parsed)
    const parsed1 = yield* Yaml.parse(stringify5)
    assert.deepStrictEqual(parsed1, parsed)
  }),
  runs
)

it.effect.prop(
  "rendered folding is idempotent and value-faithful for plain, double, folded, literal and single styles",
  [words, width],
  Effect.fnUntraced(function* ([value, columns]): Effect.fn.Return<
    void,
    YamlParseError | YamlStringifyError | Cause.NoSuchElementError
  > {
    const styles = [
      value,
      `"${value}"`,
      `'${value}'`,
      O.getOrThrow(renderBlockLiteral(value, { indent: "  " })),
      O.getOrThrow(renderBlockFolded(value, { indent: "  " }))
    ]
    for (const style of styles) {
      const source = yield* Effect.fromNullishOr(style)
      const rendered = foldRenderedScalar(source, "  ", columns)
      assert.strictEqual(foldRenderedScalar(rendered, "  ", columns), rendered)
      const parsed = yield* Yaml.parse(`${rendered}\n`)
      assert.strictEqual(parsed, value)
      assert.strictEqual(parse(`${rendered}\n`), value)
      const stringify6 = yield* Yaml.stringify(parsed)
      const parsed2 = yield* Yaml.parse(stringify6)
      assert.deepStrictEqual(parsed2, parsed)
    }
  }),
  runs
)

it.effect.prop(
  "literal and folded block formatting preserve more-indented content and stabilize canonically",
  [blockValue],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError | S.SchemaError> {
    for (const render of blockRenders) {
      const rendered = O.getOrThrow(render(value, { indent: "  ", explicitChomp: "keep" }))
      const parsed = yield* Yaml.parse(`${rendered}\n`)
      assert.strictEqual(parsed, value)
      assert.strictEqual(parse(`${rendered}\n`), value)
      const string = yield* S.decodeUnknownEffect(S.String)(parsed)
      assertSome(render(string, { indent: "  ", explicitChomp: "keep" }), rendered)
      const stringify7 = yield* Yaml.stringify(parsed)
      const parsed3 = yield* Yaml.parse(stringify7)
      assert.deepStrictEqual(parsed3, parsed)
    }
  }),
  runs
)

it.effect.prop(
  "single-quoted multiline formatting preserves quotes and newline runs and stabilizes canonically",
  [quotedValue],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError | S.SchemaError> {
    const rendered = O.getOrThrow(renderSingleQuotedMultiline(value, "  "))
    const source = rendered
    const parsed = yield* Yaml.parse(`${source}\n`)
    assert.strictEqual(parsed, value)
    assert.strictEqual(parse(`${source}\n`), value)
    const string = yield* S.decodeUnknownEffect(S.String)(parsed)
    assertSome(renderSingleQuotedMultiline(string, "  "), source)
    const stringify8 = yield* Yaml.stringify(parsed)
    const parsed4 = yield* Yaml.parse(stringify8)
    assert.deepStrictEqual(parsed4, parsed)
  }),
  runs
)
