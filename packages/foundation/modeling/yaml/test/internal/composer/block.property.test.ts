import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { YamlDocument } from "@beep/yaml/YamlDocument"
import type { YamlPair } from "@beep/yaml/YamlNode"
import { YamlNode, YamlScalar } from "@beep/yaml/YamlNode"

import {
  SemanticItem,
  SemanticKey,
  buildPairs,
  composeBlockMap,
  composeBlockSeq,
  composeFlatBlockMap,
  flattenBlockMapChildren
} from "../../../src/internal/composer/block.ts"
import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const flow = { composeFlowMap, composeFlowSeq }
class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Int.check(S.isBetween({ minimum: -100000, maximum: 100000 })),
    comment: S.String.check(S.isPattern(/^[a-z]{1,20}$/))
  })
) {}

const sampleKey = YamlScalar.make({ value: "key", style: "plain", offset: 0, length: 3 })

const sampleCst: {
  (
    sample: Sample
  ): (sequence: boolean) => { readonly text: string; readonly children: ReadonlyArray<CstNode>; readonly cst: CstNode }
  (
    sequence: boolean,
    sample: Sample
  ): { readonly text: string; readonly children: ReadonlyArray<CstNode>; readonly cst: CstNode }
} = dual(
  2,
  (
    sequence: boolean,
    sample: Sample
  ): { readonly text: string; readonly children: ReadonlyArray<CstNode>; readonly cst: CstNode } => {
    const prefix = sequence ? "- " : "key: "
    const text = `${prefix}${sample.value} # ${sample.comment}\n`
    const children: CstNode[] = sequence
      ? [
          CstNode.make({ type: "whitespace", source: "-", offset: 0, length: 1 }),
          CstNode.make({ type: "flow-scalar", source: `${sample.value}`, offset: 2, length: `${sample.value}`.length })
        ]
      : [
          CstNode.make({ type: "whitespace", source: ":", offset: 3, length: 1 }),
          CstNode.make({ type: "flow-scalar", source: `${sample.value}`, offset: 5, length: `${sample.value}`.length })
        ]
    children.push(
      CstNode.make({
        type: "comment",
        source: `# ${sample.comment}`,
        offset: prefix.length + `${sample.value}`.length + 1,
        length: sample.comment.length + 2
      })
    )
    const cst: CstNode = CstNode.make({
      type: sequence ? "block-seq" : "block-map",
      source: text,
      offset: 0,
      length: text.length,
      children
    })
    return { text, children, cst }
  }
)

const assertFlatMapAgreement: {
  (
    children: ReadonlyArray<CstNode>,
    cst: CstNode,
    first: ReturnType<typeof composeBlockMap> | ReturnType<typeof composeBlockSeq>
  ): (text: string) => void
  (
    text: string,
    children: ReadonlyArray<CstNode>,
    cst: CstNode,
    first: ReturnType<typeof composeBlockMap> | ReturnType<typeof composeBlockSeq>
  ): void
} = dual(
  4,
  (
    text: string,
    children: ReadonlyArray<CstNode>,
    cst: CstNode,
    first: ReturnType<typeof composeBlockMap> | ReturnType<typeof composeBlockSeq>
  ): void => {
    assert.deepStrictEqual(
      composeFlatBlockMap(children, 0, cst, createState(text, flow, ParseOptionsInput.make({})), sampleKey).toValue(),
      first.toValue()
    )
    const tokens = flattenBlockMapChildren(children, createState(text, flow, ParseOptionsInput.make({})))
    assert.deepStrictEqual(
      flattenBlockMapChildren(children, createState(text, flow, ParseOptionsInput.make({}))),
      tokens
    )
    const pairs: YamlPair[] = []
    buildPairs([SemanticKey.make({ kind: "key", node: sampleKey }), ...tokens], pairs, text)
    assert.deepStrictEqual(pairs, YamlNode.guards.YamlMap(first) ? first.items : [])
  }
)

const assertRenderRoundtrip: {
  (comment: string): (text: string) => Effect.Effect<void, YamlParseError | YamlStringifyError>
  (text: string, comment: string): Effect.Effect<void, YamlParseError | YamlStringifyError>
} = dual(
  2,
  Effect.fn("assertRenderRoundtrip")(function* (
    text: string,
    comment: string
  ): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
    const doc = yield* YamlDocument.parse(text)
    const rendered = yield* doc.stringify()
    const reparsed = yield* YamlDocument.parse(rendered)
    assert.deepStrictEqual(reparsed.toValue(), doc.toValue())
    assert.strictEqual(Str.includes(`# ${comment}`)(rendered), true)
    const stringify1 = yield* reparsed.stringify()
    assert.strictEqual(stringify1, rendered)
  })
)

describe("block composer property floor", () => {
  it.effect.prop(
    "SemanticItem decodes its encoding without failure and preserves schema equivalence",
    [Arbitrary.schema(SemanticItem)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(SemanticItem)(value)
      const decoded = yield* S.decodeEffect(SemanticItem)(encoded)
      assert.strictEqual(S.toEquivalence(SemanticItem)(decoded, value), true)
    }),
    runs
  )

  for (const sequence of [false, true]) {
    it.effect.prop(
      `${sequence ? "sequence" : "map"} composition is repeatable and preserves values and comments through rendering`,
      [Arbitrary.schema(Sample)],
      Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, YamlParseError | YamlStringifyError> {
        const { text, children, cst } = sampleCst(sequence, sample)
        const compose = () =>
          sequence
            ? composeBlockSeq(cst, createState(text, flow, ParseOptionsInput.make({})))
            : composeBlockMap(cst, createState(text, flow, ParseOptionsInput.make({})), sampleKey)
        const first = compose()
        assert.deepStrictEqual(compose(), first)
        assert.deepStrictEqual(
          first.toValue(),
          sequence ? [sample.value === 0 ? 0 : sample.value] : { key: sample.value === 0 ? 0 : sample.value }
        )
        if (sequence === false) assertFlatMapAgreement(text, children, cst, first)
        yield* assertRenderRoundtrip(text, sample.comment)
      }),
      runs
    )
  }
})
