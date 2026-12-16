import { assert, describe, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parse } from "yaml"

import { Yaml } from "@beep/yaml/Yaml"

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-plain-continuation-lines.md
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(200) }

// literal-case: YAML source text the generator writes, read by the parser as written
const Word = S.Array(S.Literals(["a", "b", "x", "y", "z"])).check(S.isMinLength(1), S.isMaxLength(4))

class ContinuationLine extends S.Opaque<ContinuationLine, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: YAML source text the generator writes, read by the parser as written
    lead: S.Literals(['"', "'", "|", ">"]),
    body: Word,
    closes: S.Boolean,
    tail: S.Array(Word).check(S.isMaxLength(2)),
    blankBefore: S.Boolean,
    extraIndent: S.Literals([0, 1, 2]),
    // literal-case: YAML source text the generator writes, read by the parser as written
    separation: S.Literals(["", "\t", " \t"]).annotate({
      description: "Separation blanks after the indentation: YAML 1.2 allows tabs there."
    })
  })
) {}

const Layout = S.Literals(["Map", "NestedMap", "Seq", "CompactMap", "Root", "FlowSeq"])

type Layout = typeof Layout.Type

const layouts: R.ReadonlyRecord<
  Layout,
  {
    readonly parentIndentPlusOne: number
    readonly wrapInDocument: (parts: { readonly value: string; readonly body: string }) => string
  }
> = {
  Map: { parentIndentPlusOne: 1, wrapInDocument: ({ value, body }) => `k: ${value}\n${body}z: 1\n` },
  NestedMap: { parentIndentPlusOne: 3, wrapInDocument: ({ value, body }) => `p:\n  k: ${value}\n${body}  z: 1\n` },
  Seq: { parentIndentPlusOne: 1, wrapInDocument: ({ value, body }) => `- ${value}\n${body}- w\n` },
  CompactMap: { parentIndentPlusOne: 3, wrapInDocument: ({ value, body }) => `- k: ${value}\n${body}  z: 1\n` },
  Root: { parentIndentPlusOne: 0, wrapInDocument: ({ value, body }) => `${value}\n${body}` },
  FlowSeq: { parentIndentPlusOne: 1, wrapInDocument: ({ value, body }) => `[${value}\n${body}, w]\n` }
}

const renderLine: {
  (indent: number, line: ContinuationLine): string
  (line: ContinuationLine): (indent: number) => string
} = dual(2, (indent: number, line: ContinuationLine): string => {
  const quoteClose = line.closes && (line.lead === '"' || line.lead === "'") ? line.lead : ""
  const tail = A.join(
    A.map(line.tail, (word) => ` ${A.join(word, "")}`),
    ""
  )
  const text = `${line.lead}${A.join(line.body, "")}${quoteClose}${tail}`
  return `${line.blankBefore ? "\n" : ""}${Str.repeat(indent + line.extraIndent)(" ")}${line.separation}${text}\n`
})

const render: {
  (layout: Layout, first: ReadonlyArray<string>, lines: ReadonlyArray<ContinuationLine>): string
  (first: ReadonlyArray<string>, lines: ReadonlyArray<ContinuationLine>): (layout: Layout) => string
} = dual(3, (layout: Layout, first: ReadonlyArray<string>, lines: ReadonlyArray<ContinuationLine>): string => {
  const { parentIndentPlusOne: fewestContinuationSpaces, wrapInDocument } = layouts[layout]
  return wrapInDocument({
    value: A.join(first, ""),
    body: A.join(
      A.map(lines, (line) => renderLine(fewestContinuationSpaces, line)),
      ""
    )
  })
})

describe("plain-scalar continuation lines", () => {
  it.effect.prop(
    "quote- and block-indicator-led continuation lines match the independent yaml oracle, so a shared defect cannot pass",
    [
      Arbitrary.schema(Layout),
      Arbitrary.schema(Word),
      Arbitrary.schema(S.Array(ContinuationLine).check(S.isMinLength(1), S.isMaxLength(3)))
    ],
    ([layout, first, lines]) =>
      Effect.sync(() => {
        const input = render(layout, first, lines)
        assertSuccess(Yaml.parseResult(input), parse(input))
      }),
    runs
  )

  it.effect("a quote-led line that ends at a value indicator or is tab-indented stays invalid", () =>
    Effect.sync(() => {
      for (const input of ['a: x\n  "y": 1\n', "a: x\n  'y': 1\n", 'a: x\n\t"y"\nb: 1\n']) {
        assert.throws(() => parse(input))
        Result.match(Yaml.parseResult(input), {
          onFailure: () => assert.isTrue(true),
          onSuccess: () => assert.fail(`expected ${input} to be refused`)
        })
      }
    })
  )
})
