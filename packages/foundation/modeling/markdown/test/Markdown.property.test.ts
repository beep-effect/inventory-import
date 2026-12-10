import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  Markdown,
  MarkdownDialect,
  MarkdownParseError,
  MarkdownParseOptions,
  MarkdownStringifyError
} from "@beep/markdown/Markdown"
import { Paragraph, Root } from "@beep/markdown/MarkdownNode"

import { fcRuns } from "./support/fcRuns.ts"
import { renderHtml } from "./support/htmlWriter.ts"
import { normalizeHtml } from "./support/normalizeHtml.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips = <T, E>(args: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  it.effect.prop(
    `${args.name}: decoding an encoding succeeds and preserves the value`,
    [Arbitrary.schema(args.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(args.schema)(value)
      const decoded = yield* S.decodeEffect(args.schema)(encoded)
      assert.isTrue(S.toEquivalence(args.schema)(decoded, value))
      const value1 = yield* S.encodeEffect(args.schema)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
}

describe("Markdown schema property floor", () => {
  roundTrips({ name: "MarkdownDialect", schema: MarkdownDialect })
  roundTrips({ name: "MarkdownParseOptions", schema: MarkdownParseOptions })
  roundTrips({ name: "MarkdownParseError", schema: MarkdownParseError })
  roundTrips({ name: "MarkdownStringifyError", schema: MarkdownStringifyError })
})

const Word = S.String.check(S.isPattern(/^[a-z]{1,12}$/))
class Sample extends S.Opaque<Sample, { readonly brand: unique symbol }>()(S.Struct({ title: Word, content: Word })) {}
const render = (sample: Sample): string =>
  `Title ${sample.title}\n${Str.repeat(6 + sample.title.length)("=")}\n\n+ *${sample.content}*\n+ **${sample.title}**\n\n~~~ts\n${sample.content}\n~~~\n\n> [${sample.title}](/${sample.content})\n`

for (const dialect of ["commonmark", "gfm"] as const) {
  const options = MarkdownParseOptions.make({ dialect })
  const codec = Markdown.fromString(options)
  const sourceParsedRoots = Sample.pipe(
    Arbitrary.schema,
    Arbitrary.map((sample) => Result.getOrThrow(Markdown.parseResult(render(sample), options)))
  )
  it.effect.prop(
    `${dialect} fromString codec decodes its encoding without failure and preserves semantics`,
    [sourceParsedRoots],
    Effect.fnUntraced(function* ([root]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* codec.encodeEffect(root)
      const decoded = yield* codec.decodeEffect(encoded)
      assert.deepStrictEqual(
        decoded,
        root,
        "roots are parsed from source: a synthesized Root admits offsets and unresolved references no string codec keeps"
      )
      assert.strictEqual(
        normalizeHtml(renderHtml(decoded, { gfm: dialect === "gfm" })),
        normalizeHtml(renderHtml(root, { gfm: dialect === "gfm" })),
        "semantic structure is compared independently of the codec's own encoding"
      )
      const value2 = yield* codec.encodeEffect(decoded)
      assert.strictEqual(value2, encoded)
    }),
    runs
  )
}
const defaultCodec = Markdown.MarkdownFromString
const defaultGenerated = Sample.pipe(
  Arbitrary.schema,
  Arbitrary.map((sample) => Result.getOrThrow(Markdown.parseResult(render(sample))))
)
it.effect.prop(
  "MarkdownFromString decode(encode(x)) preserves structural content and decoding never fails",
  [defaultGenerated],
  Effect.fnUntraced(function* ([root]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* defaultCodec.encodeEffect(root)
    const decoded = yield* defaultCodec.decodeEffect(encoded)
    assert.deepStrictEqual(decoded, root)
    assert.strictEqual(
      normalizeHtml(renderHtml(decoded, { gfm: true })),
      normalizeHtml(renderHtml(root, { gfm: true }))
    )
    const value3 = yield* defaultCodec.encodeEffect(decoded)
    assert.strictEqual(value3, encoded)
  }),
  runs
)

it.effect.prop(
  "parse/stringify is faithful and idempotent and retains setext, bullet, emphasis and fence spelling",
  [Arbitrary.schema(Sample), Arbitrary.schema(MarkdownDialect)],
  Effect.fnUntraced(function* ([sample, dialect]): Effect.fn.Return<void, MarkdownParseError | MarkdownStringifyError> {
    const options = MarkdownParseOptions.make({ dialect })
    const root = yield* Markdown.parse(render(sample), options)
    const formatted = yield* Markdown.stringify(root)
    const reparsed = yield* Markdown.parse(formatted, options)
    const stringify4 = yield* Markdown.stringify(reparsed)
    assert.strictEqual(stringify4, formatted)
    assert.strictEqual(
      normalizeHtml(renderHtml(reparsed, { gfm: dialect === "gfm" })),
      normalizeHtml(renderHtml(root, { gfm: dialect === "gfm" }))
    )
    assert.include(formatted, `Title ${sample.title}\n===`)
    assert.include(formatted, `+ *${sample.content}*`)
    assert.include(formatted, `~~~ts\n${sample.content}\n~~~`)
  }),
  runs
)

it.effect.prop(
  "phrasing parse/stringify preserves inline semantics and stabilizes formatting",
  [Arbitrary.schema(Sample), Arbitrary.schema(MarkdownDialect)],
  Effect.fnUntraced(function* ([sample, dialect]): Effect.fn.Return<void, MarkdownParseError | MarkdownStringifyError> {
    const options = MarkdownParseOptions.make({ dialect })
    const source = `*${sample.title}* and **${sample.content}** with [link](/${sample.title})`
    const children = yield* Markdown.parsePhrasing(source, options)
    const root = Root.make({ children: [Paragraph.make({ children })] })
    const formatted = yield* Markdown.stringify(root)
    const reparsed = Root.make({
      children: [Paragraph.make({ children: yield* Markdown.parsePhrasing(formatted, options) })]
    })
    const stringify5 = yield* Markdown.stringify(reparsed)
    assert.strictEqual(stringify5, formatted)
    assert.strictEqual(
      normalizeHtml(renderHtml(reparsed, { gfm: dialect === "gfm" })),
      normalizeHtml(renderHtml(root, { gfm: dialect === "gfm" }))
    )
  }),
  runs
)
