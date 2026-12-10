import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { SectionId } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { Eol, SectionDialect } from "@beep/managed-section/SectionDialect"
import { SectionDocument, SectionParseError, SectionReconciliation } from "@beep/managed-section/SectionDocument"
import { CheckOutcome, SyncOutcome } from "@beep/managed-section/SectionOutcome"

import { fcRuns, roundTrips } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("SectionDocument schema properties", () => {
  roundTrips("SectionDocument", SectionDocument)
  roundTrips("SectionParseError", SectionParseError)
  roundTrips("SectionReconciliation", SectionReconciliation)
})

it.effect.prop(
  "reconcile is idempotent and preserves every byte outside the declared span, including BOM",
  [Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(Eol)],
  Effect.fnUntraced(function* ([prefix, suffix, value, eol]): Effect.fn.Return<
    void,
    SectionParseError | SectionRenderError
  > {
    const safe = (text: string) => Str.replace(/\n/g, "\nuser:")(Str.replace(/\r/g, "")(text))
    const before = `\uFEFFuser:${safe(prefix)}${eol}${eol}`
    const after = `${eol}${eol}user:${safe(suffix)}`
    const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
    const old = id.section("old", { run: "before" })
    const next = id.section(`data:${safe(value)}`, { run: "after" })
    const oldBlock = yield* Effect.fromResult(SectionDialect.default.render(old, eol))
    const parsed = yield* SectionDocument.parse(before + oldBlock + after)
    const first = yield* Effect.fromResult(parsed.reconcile([next]))
    const expectedBlock = yield* Effect.fromResult(SectionDialect.default.render(next, parsed.eol))
    assert.strictEqual(first.text, before + expectedBlock + after)
    const formatted = yield* Effect.fromResult(SectionDocument.parseResult(first.text))
    const second = yield* Effect.fromResult(formatted.reconcile([next]))
    assert.strictEqual(second.text, first.text)
    assert.isFalse(second.changed)
    assert.strictEqual(second.outcomes.length, 1)
    assertTrue(A.every(second.outcomes, SyncOutcome.$is("Unchanged")))
    assertTrue(CheckOutcome.$is("UpToDate")(formatted.check(next)))
    const reparsed = yield* SectionDocument.parse(formatted.text)
    assert.isTrue(SectionDocument.equivalence(reparsed, formatted))
  }),
  runs
)

// literal-case: whitespace characters for blank-prefix property testing
const BlankCharacter = S.Literals([" ", "\t", "\n"])
const BlankPrefix = S.Array(BlankCharacter)

it.effect.prop(
  "first insertion preserves every byte of empty and blank prefixes and reaches a fixed point",
  [Arbitrary.schema(BlankPrefix), Arbitrary.schema(S.Boolean), Arbitrary.schema(S.String), Arbitrary.schema(Eol)],
  Effect.fnUntraced(function* ([whitespace, bom, value, eol]): Effect.fn.Return<
    void,
    SectionParseError | SectionRenderError
  > {
    const prefix =
      (bom ? "\uFEFF" : "") +
      A.join(
        A.map(whitespace, (character) => (character === "\n" ? eol : character)),
        ""
      )
    const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
    const section = id.section(`data:${Str.replace(/\n/g, "\ndata:")(Str.replace(/\r/g, "")(value))}`)
    const parsed = yield* SectionDocument.parse(prefix)
    const block = yield* Effect.fromResult(SectionDialect.default.render(section, parsed.eol))
    const separator =
      Str.isEmpty(prefix) || Str.endsWith(parsed.eol + parsed.eol)(prefix)
        ? ""
        : Str.endsWith(parsed.eol)(prefix)
          ? parsed.eol
          : parsed.eol + parsed.eol
    const first = yield* Effect.fromResult(parsed.reconcile([section]))
    assert.strictEqual(first.text, prefix + separator + block + parsed.eol)
    assert.strictEqual(Str.slice(0, prefix.length)(first.text), prefix)
    assert.strictEqual(first.outcomes.length, 1)
    assertTrue(A.every(first.outcomes, SyncOutcome.$is("Created")))
    const formatted = yield* SectionDocument.parse(first.text)
    assertTrue(CheckOutcome.$is("UpToDate")(formatted.check(section)))
    const second = yield* Effect.fromResult(formatted.reconcile([section]))
    assert.strictEqual(second.text, first.text)
    assert.isFalse(second.changed)
    assert.strictEqual(second.outcomes.length, 1)
    assertTrue(A.every(second.outcomes, SyncOutcome.$is("Unchanged")))
    const reparsed = yield* SectionDocument.parse(formatted.text)
    assert.isTrue(SectionDocument.equivalence(reparsed, formatted))
  }),
  runs
)
