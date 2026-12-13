/**
 * Property tests for the internal YAML document framing and stream splitting helpers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { PnpmStream, SelectedDocument, selectSoleDocument, splitPnpmStream } from "../../src/internal/documents.ts"
import { defaultRuns, roundTrips } from "../support/fcRuns.ts"

roundTrips("SelectedDocument", SelectedDocument)
roundTrips("PnpmStream", PnpmStream)

const renderTwoDocuments = Effect.fnUntraced(function* (input: {
  readonly preamble: unknown
  readonly main: unknown
}): Effect.fn.Return<string, YamlStringifyError> {
  const first = yield* Yaml.stringify(input.preamble)
  const second = yield* Yaml.stringify(input.main)
  return `${first}\n---\n${second}`
})

it.effect.prop(
  "document readers retain YAML values through idempotent rendering and reparsing",
  [Arbitrary.schema(S.Struct({ value: S.String }))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
    const text = yield* Yaml.stringify(value)
    const selected = yield* selectSoleDocument(text)
    const stream = yield* splitPnpmStream(text)
    assert.deepStrictEqual(selected.document, value)
    assert.deepStrictEqual(stream.main, value)
    const canonical = yield* Yaml.stringify(selected.document)
    const canonicalSelected = yield* selectSoleDocument(canonical)
    const rerendered = yield* Yaml.stringify(canonicalSelected.document)
    assert.strictEqual(rerendered, canonical)
    const reparsedSelected = yield* selectSoleDocument(canonical)
    assert.deepStrictEqual(reparsedSelected, selected)
    const reparsedStream = yield* splitPnpmStream(canonical)
    assert.deepStrictEqual(reparsedStream, stream)
  }),
  defaultRuns
)

it.effect.prop(
  "two-document splitting retains both positions through rendering and reparsing",
  [Arbitrary.schema(S.Struct({ preamble: S.Struct({ env: S.String }), main: S.Struct({ value: S.String }) }))],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
    const text = yield* renderTwoDocuments({ preamble: sample.preamble, main: sample.main })
    const split = yield* splitPnpmStream(text)
    assert.deepStrictEqual(split, PnpmStream.make({ preamble: sample.preamble, main: sample.main, documents: 2 }))
    const canonical = yield* renderTwoDocuments({ preamble: split.preamble, main: split.main })
    assert.strictEqual(canonical, text)
    const reparsed = yield* splitPnpmStream(canonical)
    assert.deepStrictEqual(reparsed, split)
    const rerendered = yield* renderTwoDocuments({ preamble: reparsed.preamble, main: reparsed.main })
    assert.strictEqual(rerendered, canonical)
  }),
  defaultRuns
)
