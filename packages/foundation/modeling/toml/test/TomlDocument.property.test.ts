import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

import { Toml, TomlParseError, TomlStringifyError } from "@beep/toml/Toml"
import { TomlDocument } from "@beep/toml/TomlDocument"

class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.String,
    count: S.Int.check(S.isBetween({ minimum: -1000000, maximum: 1000000 })),
    crlf: S.Boolean,
    duplicate: S.Boolean
  })
) {}
const codec = TomlDocument.schema()
const parsedDocuments = S.toType(codec).annotate({
  toCodecArbitrary: () =>
    S.link<TomlDocument>()(Sample, {
      decode: SchemaGetter.transformEffect(
        Effect.fnUntraced(function* (
          sample: Sample
        ): Effect.fn.Return<TomlDocument, TomlParseError | TomlStringifyError> {
          const eol = sample.crlf ? "\r\n" : "\n"
          const valueText = yield* Toml.stringify({ title: sample.title, count: sample.count })
          const text = `# retained comment${eol}${eol}${Str.replaceAll("\n", eol)(valueText)}${sample.duplicate ? `count = 2${eol}` : ""}# EOF`
          return yield* TomlDocument.parse(text)
        }, Effect.orDie)
      ),
      encode: SchemaGetter.forbiddenEncoding
    })
})
describe("lossless document laws", () => {
  roundTrips("document data schema", TomlDocument)
  it.effect.prop(
    "text codec decode(encode(x)) identity and total decoding",
    [Arbitrary.schema(parsedDocuments)],
    Effect.fnUntraced(function* ([doc]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(codec)(doc)
      const decoded = yield* S.decodeEffect(codec)(encoded)
      assertTrue(TomlDocument.equivalence(doc, decoded))
      const value2 = yield* S.encodeEffect(codec)(decoded)
      assert.strictEqual(value2, encoded)
    }),
    runs
  )
  it.effect.prop(
    "document codec identity, source fidelity and stringify idempotence",
    [Arbitrary.schema(Sample)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<
      void,
      S.SchemaError | TomlParseError | TomlStringifyError
    > {
      const eol = sample.crlf ? "\r\n" : "\n"
      const valueText = yield* Toml.stringify({ title: sample.title, count: sample.count })
      const text = `# retained comment${eol}${eol}${Str.replaceAll("\n", eol)(valueText)}${sample.duplicate ? `count = 2${eol}` : ""}# EOF`
      const doc = yield* TomlDocument.parse(text)
      const encoded = yield* S.encodeEffect(codec)(doc)
      const decoded = yield* S.decodeEffect(codec)(encoded)
      assertTrue(TomlDocument.equivalence(doc, decoded))
      assert.strictEqual(encoded, text)
      assert.strictEqual(decoded.stringify(), text)
      assert.strictEqual((yield* TomlDocument.parse(decoded.stringify())).stringify(), doc.stringify())
      if (sample.duplicate) {
        const result3 = yield* Effect.result(decoded.toValue())
        assertFailure(result3, TomlParseError.make({ diagnostics: doc.diagnostics }))
      } else {
        const toValue4 = yield* decoded.toValue()
        const parsed6 = yield* Toml.parse(text)
        assert.deepStrictEqual(toValue4, parsed6)
        const toValue9 = yield* decoded.toValue()
        const stringify7 = yield* Toml.stringify(toValue9)
        const parsed5 = yield* Toml.parse(stringify7)
        const toValue8 = yield* doc.toValue()
        assert.deepStrictEqual(parsed5, toValue8)
      }
    }),
    runs
  )
})
