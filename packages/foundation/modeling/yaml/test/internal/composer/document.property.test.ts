import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { YamlMap } from "@beep/yaml/YamlNode"

import {
  composeAllDocuments,
  composeDocument,
  composeFirstDocument,
  composeFirstDocumentCounted
} from "../../../src/internal/composer/document.ts"
import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import { parseCSTAll } from "../../../src/internal/cstParser.ts"
import { ParseOptionsInput, StringifyOptionsInput } from "../../../src/internal/options.ts"
import type { RawYamlDocument } from "../../../src/internal/rawDocument.ts"
import { stringifyDocument, stringifyValue } from "../../../src/internal/stringifier.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    count: S.Int.check(S.isBetween({ minimum: -10000, maximum: 10000 })),
    enabled: S.Boolean,
    tags: S.Array(S.String)
  })
) {}
const direct = (text: string): RawYamlDocument => {
  const [cst] = parseCSTAll(text)
  if (P.isUndefined(cst)) return composeFirstDocument(text, ParseOptionsInput.make({}))
  return composeDocument(createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})), false)(cst)
}
const parsers = [
  (text: string) => composeFirstDocument(text, ParseOptionsInput.make({})),
  (text: string) => composeFirstDocumentCounted(text, ParseOptionsInput.make({})).document,
  direct
]

type ComposedDocument = ReturnType<typeof composeFirstDocument>

const assertReadmeComments = (document: ComposedDocument) => {
  expect(document.errors).toEqual([])
  expect(document.commentBefore).toBe(" document")
  expect(document.comment).toBe(" trailing")
  expect(document.contents?.commentBefore).toBe(" root")
  assertTrue(S.is(YamlMap)(document.contents))
}

const assertInlineScalarSpan: {
  (text: string, value: number): (document: ComposedDocument) => void
  (document: ComposedDocument, text: string, value: number): void
} = dual(3, (document: ComposedDocument, text: string, value: number): void => {
  const scalar = S.is(YamlMap)(document.contents) ? document.contents.items[0]?.value : null
  expect(scalar?.comment).toBe(" inline")
  if (P.isNotUndefined(scalar) && P.isNotNull(scalar))
    expect(Str.slice(scalar.offset, scalar.offset + scalar.length)(text)).toBe(`${value}`)
})

const assertReadmeRoundtrip = (document: ComposedDocument) => {
  const formatted = stringifyDocument(document, StringifyOptionsInput.make({}))
  const reparsed = composeFirstDocument(formatted, ParseOptionsInput.make({}))
  expect(reparsed.contents?.toValue()).toEqual(document.contents?.toValue())
  expect(reparsed.commentBefore).toBe(document.commentBefore)
  expect(reparsed.comment).toBe(document.comment)
  expect(reparsed.contents?.commentBefore).toBe(document.contents?.commentBefore)
  assertTrue(S.is(YamlMap)(reparsed.contents))
  if (S.is(YamlMap)(reparsed.contents)) expect(reparsed.contents.items[0]?.value?.comment).toBe(" inline")
  expect(stringifyDocument(reparsed, StringifyOptionsInput.make({}))).toBe(formatted)
}

describe("document composer property floor", () => {
  for (const [index, parse] of parsers.entries()) {
    it.effect.prop(
      `parser ${index}: value fidelity and canonical rendering idempotence`,
      [Arbitrary.schema(Sample)],
      ([value]) =>
        Effect.sync(() => {
          const parsed = parse(stringifyValue(value, StringifyOptionsInput.make({})))
          expect(parsed.errors).toEqual([])
          expect(parsed.contents?.toValue()).toEqual(value)
          const formatted = stringifyDocument(parsed, StringifyOptionsInput.make({}))
          const reparsed = parse(formatted)
          expect(reparsed.errors).toEqual([])
          expect(reparsed.contents?.toValue()).toEqual(parsed.contents?.toValue())
          expect(stringifyDocument(reparsed, StringifyOptionsInput.make({}))).toBe(formatted)
        }),
      runs
    )
  }

  it.effect.prop(
    "all-document parsing preserves every value, framing and document comment at a fixed point",
    [Arbitrary.schema(S.Array(Sample).check(S.isMinLength(1)))],
    ([values]) =>
      Effect.sync(() => {
        const text = A.join(
          A.map(
            values,
            (value) => `# header\n---\n${stringifyValue(value, StringifyOptionsInput.make({}))}...\n# tail\n`
          ),
          ""
        )
        const parsed = composeAllDocuments(text, ParseOptionsInput.make({}))
        expect(parsed.streamErrors).toEqual([])
        expect(A.map(parsed.documents, (document) => document.contents?.toValue())).toEqual(values)
        const formatted = A.join(
          A.map(parsed.documents, (document) => stringifyDocument(document, StringifyOptionsInput.make({}))),
          ""
        )
        const reparsed = composeAllDocuments(formatted, ParseOptionsInput.make({}))
        expect(reparsed.streamErrors).toEqual([])
        expect(A.map(reparsed.documents, (document) => document.contents?.toValue())).toEqual(values)
        expect(A.map(reparsed.documents, (document) => [document.commentBefore, document.comment])).toEqual(
          A.map(parsed.documents, (document) => [document.commentBefore, document.comment])
        )
        expect(
          A.join(
            A.map(reparsed.documents, (document) => stringifyDocument(document, StringifyOptionsInput.make({}))),
            ""
          )
        ).toBe(formatted)
      }),
    runs
  )

  it.effect.prop(
    "README fidelity: composition retains comments and exact source spans while canonicalizing",
    [Arbitrary.schema(S.Int)],
    ([value]) =>
      Effect.sync(() => {
        const text = `# document\n---\n# root\nvalue: ${value} # inline\n...\n# trailing\n`
        const document = composeFirstDocument(text, ParseOptionsInput.make({}))
        assertReadmeComments(document)
        assertInlineScalarSpan(document, text, value)
        assertReadmeRoundtrip(document)
      }),
    runs
  )
})
