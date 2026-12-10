import { assert, describe, it } from "@effect/vitest"
import { assertFalse } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { Section } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import { UnknownValue } from "@beep/schema/Wire"

import { ReconcileInput, ReconcileOutput, reconcile } from "../../src/internal/reconcile.ts"
import { normalizeEol, scan } from "../../src/internal/scan.ts"
import { fcRuns, roundTrips } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("exported schema round trips", () => {
  roundTrips("ReconcileInput", ReconcileInput)
  roundTrips("ReconcileOutput", ReconcileOutput)
})

it.effect.prop(
  "reconciliation is idempotent and preserves every byte outside declared spans including BOM and foreign blocks",
  [Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([lead, tail, body]): Effect.fn.Return<void, S.SchemaError | SectionRenderError> {
    const encodedLead = yield* UnknownValue.FromJson.encodeEffect(lead)
    const encodedTail = yield* UnknownValue.FromJson.encodeEffect(tail)
    const encodedBody = yield* UnknownValue.FromJson.encodeEffect(body)
    const old = Section.make({ key: "tool", commentStyle: CommentStyle.hash, content: "old" })
    const updated = Section.make({
      key: "tool",
      commentStyle: CommentStyle.hash,
      content: normalizeEol(encodedBody),
      attributes: { version: "2" }
    })
    const foreign = Section.make({
      key: "foreign",
      commentStyle: CommentStyle.slash,
      content: "keep exactly",
      attributes: { owner: "other" }
    })
    const oldBlock = yield* Effect.fromResult(SectionDialect.default.render(old))
    const newBlock = yield* Effect.fromResult(SectionDialect.default.render(updated))
    const foreignBlock = yield* Effect.fromResult(SectionDialect.default.render(foreign))
    const prefix = `\uFEFF${encodedLead}\r\n${foreignBlock}\r\n`
    const suffix = `\r\n${encodedTail}\t\r\n`
    const text = `${prefix}${oldBlock}${suffix}`
    const parsed = scan(text, SectionDialect.default)
    assert.strictEqual(parsed.ok, true)
    if (parsed.ok) {
      const result = yield* Effect.fromResult(
        reconcile(
          ReconcileInput.make({
            text,
            placed: parsed.sections,
            declared: [updated],
            dialect: SectionDialect.default,
            eol: "\n"
          })
        )
      )
      assert.strictEqual(result.text, `${prefix}${newBlock}${suffix}`)
      const reparsed = scan(result.text, SectionDialect.default)
      assert.strictEqual(reparsed.ok, true)
      if (reparsed.ok) {
        const again = yield* Effect.fromResult(
          reconcile(
            ReconcileInput.make({
              text: result.text,
              placed: reparsed.sections,
              declared: [updated],
              dialect: SectionDialect.default,
              eol: "\n"
            })
          )
        )
        assert.strictEqual(again.text, result.text)
        assertFalse(again.changed)
        assert.deepStrictEqual(
          A.map(reparsed.sections, (entry) => entry.section.key),
          ["foreign", "tool"]
        )
      }
    }
  }),
  runs
)
