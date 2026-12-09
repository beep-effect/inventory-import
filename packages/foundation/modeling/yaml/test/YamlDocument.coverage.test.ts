import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { YamlDocument, documentFromRaw } from "@beep/yaml/YamlDocument"
import type { YamlNode } from "@beep/yaml/YamlNode"
import { YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"

import { MAX_NESTING_DEPTH } from "../src/internal/composer/state.ts"
import { RawDiagnostic, rethrowForeign } from "../src/internal/diagnostics.ts"
import { RawDirective, RawYamlDocument } from "../src/internal/rawDocument.ts"

const tooDeep = A.reduce(
  A.range(0, MAX_NESTING_DEPTH + 1),
  YamlScalar.make({ value: "leaf", style: "plain", offset: 0, length: 4 }),
  (inner: YamlNode): YamlNode => YamlSeq.make({ items: [inner], style: "flow", offset: 0, length: 1 })
)
const nestedTooDeep = YamlDocument.make({ contents: tooDeep, errors: [], warnings: [], directives: [] })
describe("document uncovered contracts", () => {
  it.effect(
    "stream fatal diagnostics aggregate from directives and documents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError | ReadonlyArray<YamlDocument>> {
      const documents = yield* YamlDocument.parseAll("---\na: 1\n---\nb: 2\n")
      assert.deepStrictEqual(
        A.map(documents, (doc) => doc.toValue()),
        [{ a: 1 }, { b: 2 }]
      )
      const tagStream = "%TAG !e! tag:example.com,2020:\n---\na: !e!foo x\n---\nb: !e!foo y\n"
      const localTags = yield* Effect.flip(YamlDocument.parseAll(tagStream))
      assert.instanceOf(localTags, YamlParseError)
      assert.strictEqual(localTags.input, tagStream)
      assert.deepStrictEqual(
        A.map(localTags.diagnostics, (d) => d.code),
        ["UnresolvedTag"]
      )
      const explicitEnd = "%TAG !e! tag:example.com,2000:\n---\n!e!foo bar\n...\n---\n!e!foo baz\n"
      const error = yield* Effect.flip(YamlDocument.parseAll(explicitEnd))
      assert.instanceOf(error, YamlParseError)
      assert.strictEqual(error.input, explicitEnd)
      assert.deepStrictEqual(
        A.map(error.diagnostics, (d) => [d.code, d.offset]),
        [["UnresolvedTag", 54]]
      )
      for (const input of ["a: 1\n%YAML 1.2\n---\nb: 2", "---\n*missing"]) {
        const error = yield* Effect.flip(YamlDocument.parseAll(input))
        assert.strictEqual(error.input, input)
        assert.isAbove(error.diagnostics.length, 0)
      }
    })
  )
  it.effect(
    "nesting past the limit becomes typed document and codec failures",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const error = yield* Effect.flip(nestedTooDeep.stringify())
      assert.instanceOf(error, YamlStringifyError)
      assert.deepStrictEqual(
        A.map(error.diagnostics, (d) => d.code),
        ["NestingDepthExceeded"]
      )
      assert.include(
        (yield* Effect.flip(S.encodeEffect(YamlDocument.schema())(nestedTooDeep))).message,
        "Nesting depth"
      )
    })
  )
  it.effect(
    "unexpected scalar getter defects propagate without becoming stringify errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const defect = YamlStringifyError.make({ diagnostics: [], value: "getter" })
      const scalar = YamlScalar.make({ value: "x", style: "plain", offset: 0, length: 1 })
      const node = Object.defineProperty(scalar, "value", {
        get: () => rethrowForeign(defect)
      })
      const doc = YamlDocument.make({ contents: node, errors: [], warnings: [], directives: [] })
      const exit = yield* Effect.exit(doc.stringify())
      assertExitFailure(exit, Cause.die(defect))
    })
  )
  it.effect("raw bridging materializes errors, warnings and directive positions in both dual forms", () =>
    Effect.sync(() => {
      const raw = RawYamlDocument.make({
        contents: null,
        errors: [RawDiagnostic.make({ code: "UnexpectedToken", message: "bad", offset: 2, length: 1 })],
        warnings: [RawDiagnostic.make({ code: "DuplicateKey", message: "duplicate", offset: 0, length: 1 })],
        directives: [RawDirective.make({ name: "YAML", parameters: ["1.2"] })],
        hasDocumentStart: false,
        hasDocumentEnd: false,
        hasDocumentStartTab: false
      })
      const doc = documentFromRaw(raw, "a\nb")
      assert.deepStrictEqual(documentFromRaw("a\nb")(raw), doc)
      assert.deepStrictEqual(
        A.map(doc.errors, (d) => [d.line, d.character]),
        [[1, 0]]
      )
      assert.deepStrictEqual(
        A.map(doc.warnings, (d) => d.code),
        ["DuplicateKey"]
      )
      assert.strictEqual(doc.directives.length, 1)
    })
  )
})
