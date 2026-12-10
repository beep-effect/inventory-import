import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { Section } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"

import { ScanFailure, ScanFailureReason, ScanResult, detectEol, normalizeEol, scan } from "../../src/internal/scan.ts"
import { fcRuns, roundTrips } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("exported schema round trips", () => {
  roundTrips("ScanFailureReason", ScanFailureReason)
  roundTrips("ScanFailure", ScanFailure)
  roundTrips("ScanResult", ScanResult)
})

// literal-case: raw character fixtures for scan property testing
const content = S.Literals(["a", " ", "\n", "\r\n", "😀", "\t"]).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map(A.join(""))
)

it.effect.prop(
  "normalization is idempotent and line-ending detection survives canonical conversion",
  [Arbitrary.schema(S.String)],
  ([text]) =>
    Effect.sync(() => {
      const normalized = normalizeEol(text)
      assert.strictEqual(normalizeEol(normalized), normalized)
      assert.strictEqual(detectEol(text), Str.includes("\r\n")(text) ? "\r\n" : "\n")
      assert.strictEqual(detectEol(detectEol(text)), detectEol(text))
      assert.strictEqual(normalizeEol(Str.replace(/\n/g, "\r\n")(normalized)), normalized)
    }),
  runs
)

// literal-case: LF and CRLF line-ending fixtures for scan property testing
const EolFixture = S.Literals(["\n", "\r\n"])

it.effect.prop(
  "scan/render fidelity retains content, attributes and identity with either EOL",
  [content, Arbitrary.schema(EolFixture)],
  Effect.fnUntraced(function* ([body, eol]): Effect.fn.Return<void, SectionRenderError> {
    const section = Section.make({
      key: "tool",
      commentStyle: CommentStyle.hash,
      content: normalizeEol(body),
      attributes: { origin: "ci", mode: "strict" }
    })
    const rendered = yield* Effect.fromResult(SectionDialect.default.render(section, eol))
    const parsed = scan(rendered, SectionDialect.default)
    assert.strictEqual(parsed.ok, true)
    if (parsed.ok) {
      assert.strictEqual(parsed.sections.length, 1)
      for (const placed of parsed.sections) {
        assertTrue(Eq.equals(placed.section, section))
        assert.strictEqual(Str.slice(placed.start, placed.end)(rendered), rendered)
        const formatted = yield* Effect.fromResult(SectionDialect.default.render(placed.section, eol))
        assert.strictEqual(formatted, rendered)
        const reparsed = scan(formatted, SectionDialect.default)
        assert.strictEqual(reparsed.ok, true)
        if (reparsed.ok) assertTrue(Eq.equals(reparsed.sections[0]?.section, placed.section))
      }
    }
  }),
  runs
)
