import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { SectionId } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import { SyncOutcome } from "@beep/managed-section/SectionOutcome"

import { ReconcileInput, reconcile } from "../../src/internal/reconcile.ts"
import { scan } from "../../src/internal/scan.ts"

describe("reconciliation cached render invariants", () => {
  it.effect(
    "inserts missing siblings on either side of a present slot using their pre-rendered blocks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SectionRenderError> {
      const a = SectionId.make({ key: "a", commentStyle: CommentStyle.hash }).section("first")
      const b = SectionId.make({ key: "b", commentStyle: CommentStyle.hash }).section("middle")
      const c = SectionId.make({ key: "c", commentStyle: CommentStyle.hash }).section("last")
      const aBlock = yield* Effect.fromResult(SectionDialect.default.render(a))
      const bBlock = yield* Effect.fromResult(SectionDialect.default.render(b))
      const cBlock = yield* Effect.fromResult(SectionDialect.default.render(c))
      const text = `before\n${bBlock}\nafter`
      const parsed = scan(text, SectionDialect.default)
      assert.strictEqual(parsed.ok, true)
      if (parsed.ok) {
        const output = yield* Effect.fromResult(
          reconcile(
            ReconcileInput.make({
              text,
              placed: parsed.sections,
              declared: [a, b, c],
              dialect: SectionDialect.default,
              eol: "\n"
            })
          )
        )
        assert.strictEqual(output.text, `before\n${aBlock}\n\n${bBlock}\n\n${cBlock}\nafter`)
        assert.strictEqual(output.changed, true)
        assert.strictEqual(output.outcomes.length, 3)
        assertTrue(SyncOutcome.$is("Created")(output.outcomes[0]))
        assertTrue(SyncOutcome.$is("Unchanged")(output.outcomes[1]))
        assertTrue(SyncOutcome.$is("Created")(output.outcomes[2]))
      }
    })
  )
})
