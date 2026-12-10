import { assert, describe, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { Section, SectionId, SectionKey } from "@beep/managed-section/Section"
import { Eol, SectionDialect, SectionRenderError } from "@beep/managed-section/SectionDialect"
import type { SectionParseError } from "@beep/managed-section/SectionDocument"
import { SectionDocument } from "@beep/managed-section/SectionDocument"
import { CheckOutcome } from "@beep/managed-section/SectionOutcome"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("SectionDialect schema properties", () => {
  roundTrips("Eol", Eol)
  roundTrips("SectionDialect", SectionDialect)
  roundTrips("SectionRenderError", SectionRenderError)
})

const StyleIndex = S.Literals([0, 1, 2, 3, 4, 5])
const styles = [
  CommentStyle.hash,
  CommentStyle.slash,
  CommentStyle.semicolon,
  CommentStyle.dash,
  CommentStyle.html,
  CommentStyle.block
] as const

it.effect.prop(
  "render/parse preserves content, attributes and markers and reaches a formatting fixed point",
  [Arbitrary.schema(SectionKey), Arbitrary.schema(S.String), Arbitrary.schema(Eol), Arbitrary.schema(StyleIndex)],
  Effect.fnUntraced(function* ([key, value, eol, index]): Effect.fn.Return<
    void,
    SectionRenderError | SectionParseError | Cause.NoSuchElementError
  > {
    const id = SectionId.make({ key, commentStyle: styles[index] })
    const contentNoLineOfWhichCanFormAMarker = `data:${Str.replace(/\n/g, "\ndata:")(Str.replace(/\r/g, "")(value))}`
    const section = id.section(contentNoLineOfWhichCanFormAMarker, { origin: "property", key })
    const rendered = yield* Effect.fromResult(SectionDialect.default.render(section, eol))
    const parsed = yield* SectionDocument.parse(rendered, SectionDialect.default)
    const recovered = yield* Effect.fromOption(parsed.read(id))
    assert.isTrue(Section.equivalence(recovered, section))
    const rerendered = yield* Effect.fromResult(SectionDialect.default.render(recovered, eol))
    assert.strictEqual(rerendered, rendered)
    const reparsed = yield* Effect.fromResult(SectionDocument.parseResult(rerendered, SectionDialect.default))
    assert.isTrue(SectionDocument.equivalence(reparsed, parsed))
    assert.strictEqual(
      SectionDialect.default.beginMarker(id),
      Str.replace(` origin="property" key="${key}"`, "")(Str.split(eol)(rendered)[0])
    )
    assertSome(A.last(Str.split(eol)(rendered)), SectionDialect.default.endMarker(id))
  }),
  runs
)

it.effect.prop(
  "trailing bare CR refuses LF rendering and preserves full fidelity with CRLF",
  [Arbitrary.schema(SectionKey), Arbitrary.schema(S.String), Arbitrary.schema(StyleIndex)],
  Effect.fnUntraced(function* ([key, value, index]): Effect.fn.Return<
    void,
    SectionRenderError | SectionParseError | Cause.NoSuchElementError
  > {
    const id = SectionId.make({ key, commentStyle: styles[index] })
    const content = `data:${Str.replace(/\n/g, "\ndata:")(Str.replace(/\r/g, "")(value))}\r`
    const section = id.section(content, { origin: "property", key })
    const failure = Result.match(SectionDialect.default.render(section, "\n"), {
      onFailure: (error) => error,
      onSuccess: () => assert.fail("LF must refuse a trailing bare CR")
    })
    assert.strictEqual(failure.reason, "TrailingCarriageReturn")
    assert.strictEqual(failure.key, key)
    const rendered = yield* Effect.fromResult(SectionDialect.default.render(section, "\r\n"))
    const parsed = yield* SectionDocument.parse(rendered, SectionDialect.default)
    const recovered = yield* Effect.fromOption(parsed.read(id))
    assert.isTrue(Section.equivalence(recovered, section))
    assert.strictEqual(recovered.content, content)
    const rerendered = yield* Effect.fromResult(SectionDialect.default.render(recovered, "\r\n"))
    assert.strictEqual(rerendered, rendered)
    const reparsed = yield* SectionDocument.parse(rerendered, SectionDialect.default)
    assert.isTrue(SectionDocument.equivalence(reparsed, parsed))
    assertTrue(CheckOutcome.$is("UpToDate")(parsed.check(section)))
    const repeated = yield* Effect.fromResult(parsed.reconcile([section]))
    assert.strictEqual(repeated.text, rendered)
    assert.isFalse(repeated.changed)
  }),
  runs
)
