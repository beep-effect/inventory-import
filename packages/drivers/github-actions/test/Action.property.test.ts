import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { describeCause } from "@beep/github-actions/Action"

import { fcRuns } from "./support/fcRuns.ts"

class Diagnostic extends S.Opaque<Diagnostic, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Diagnostic", { message: S.String })
) {}

const runs = { arbitrary: fcRuns(100) }

// The rendered text is "[Diagnostic]" then ": " and the message when there is one.

it.effect.prop(
  "tagged diagnostics preserve tag and message across failure and defect rendering",
  [Arbitrary.schema(S.String)],
  ([message]) =>
    Effect.sync(() => {
      const error = Diagnostic.make({ message })
      const rendered = describeCause(Cause.fail(error))
      const expected = Str.isEmpty(message) ? "[Diagnostic]" : `[Diagnostic]: ${message}`
      assert.strictEqual(
        rendered,
        expected,
        "Diagnostic formatting accepts a Cause and returns text, so it has no self-composition or inverse parser. Its fidelity law preserves both fields."
      )
      assert.strictEqual(describeCause(Cause.die(error)), `[defect] ${rendered}`)
      assert.strictEqual(describeCause(Cause.fail(Struct.assign(error, {}))), rendered)
      assert.strictEqual(Str.slice(Str.isEmpty(message) ? 12 : 14)(rendered), message)
    }),
  runs
)
