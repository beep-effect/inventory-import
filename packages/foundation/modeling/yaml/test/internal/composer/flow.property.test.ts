import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"
import { YamlDocument } from "@beep/yaml/YamlDocument"
import { YamlFormat } from "@beep/yaml/YamlFormat"
import type { YamlNode, YamlPair } from "@beep/yaml/YamlNode"

import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "../../../src/internal/composer/flow.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import { childrenOf } from "../../../src/internal/cst.ts"
import { parseCSTAll } from "../../../src/internal/cstParser.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  S.Struct({
    values: S.Array(S.Int.check(S.isBetween({ minimum: -1000, maximum: 1000 }))),
    map: S.Boolean
  })
) {}
const sourceOf = (sample: Sample): string =>
  sample.map
    ? `{${A.join(
        A.map(sample.values, (value, index) => `k${index}: ${value}`),
        ", "
      )}}`
    : `[${A.join(
        A.map(sample.values, (value) => `"${value}"`),
        ", "
      )}]`
const compose = (text: string) => {
  const cst = O.getOrThrowWith(
    A.findFirst(
      A.flatMap(A.take(parseCSTAll(text), 1), childrenOf),
      (child) => child.type === "flow-map" || child.type === "flow-seq"
    ),
    () => Error("Expected flow collection")
  )
  const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
  return { cst, state, node: cst.type === "flow-map" ? composeFlowMap(cst, state) : composeFlowSeq(cst, state) }
}

describe("flow composer properties", () => {
  it.effect.prop(
    "map and sequence composition preserves stringify fidelity and format idempotence",
    [Arbitrary.schema(Sample)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const source = sourceOf(sample)
      const first = compose(source)
      assert.deepStrictEqual(first.state.errors.items(), [])
      const value = first.node.toValue()
      const stringify1 = yield* Yaml.stringify(value)
      const parsed = yield* Yaml.parse(stringify1)
      assert.deepStrictEqual(parsed, value)
      const once = YamlFormat.formatToString(source)
      assert.strictEqual(YamlFormat.formatToString(once), once)
      assert.deepStrictEqual((yield* YamlDocument.parse(once)).toValue(), value)
      assert.deepStrictEqual(compose(source).node, first.node)
    }),
    runs
  )

  it.effect.prop(
    "flattening is deterministic and agrees with sequence composition",
    [S.Int.pipe(S.Array, Arbitrary.schema)],
    ([values]) =>
      Effect.sync(() => {
        const text = `[${A.join(
          A.map(values, (value) => `"${value}"`),
          ", "
        )}]`
        const { cst, node } = compose(text)
        const children = childrenOf(cst)
        const first = flattenFlowChildren(
          children,
          createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
        )
        assert.deepStrictEqual(
          flattenFlowChildren(
            children,
            createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
          ),
          first
        )
        assert.deepStrictEqual(
          A.flatMap(first, (item) =>
            item.kind === "node" && P.isNotUndefined(item.node) ? [item.node.toValue()] : []
          ),
          node.toValue()
        )
        assert.deepStrictEqual(node.toValue(), A.map(values, String))
      }),
    runs
  )

  it.effect.prop(
    "own-line comments lead the following item and same-line comments trail it",
    [Arbitrary.schema(S.Int)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
      const text = `[\n# before\n${value}, # after\n]`
      const { node } = compose(text)
      const item = A.head<YamlPair | YamlNode>(node.items).pipe(
        O.filter((first): first is YamlNode => "commentBefore" in first),
        O.getOrThrowWith(() => Error("Expected commented sequence item"))
      )
      assert.strictEqual(item.commentBefore, " before")
      assert.strictEqual(item.comment, " after")
      const document = yield* YamlDocument.parse(text)
      const rendered = yield* document.stringify()
      const reparsed = yield* YamlDocument.parse(rendered)
      assert.deepStrictEqual(reparsed.toValue(), document.toValue())
      assert.strictEqual(YamlFormat.formatToString(YamlFormat.formatToString(text)), YamlFormat.formatToString(text))
      assert.include(rendered, "# before")
      assert.include(rendered, "# after")
    }),
    runs
  )
})
