import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { MarkdownDiagnostic, MarkdownParseErrorCode } from "@beep/markdown/MarkdownDiagnostic"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("MarkdownDiagnostic schema property floor", () => {
  it.effect.prop(
    "MarkdownParseErrorCode: decoding an encoding succeeds and preserves the value",
    [Arbitrary.schema(MarkdownParseErrorCode)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(MarkdownParseErrorCode)(value)
      const decoded = yield* S.decodeEffect(MarkdownParseErrorCode)(encoded)
      assert.strictEqual(decoded, value)
    }),
    runs
  )

  it.effect.prop(
    "MarkdownDiagnostic: decoding an encoding succeeds and preserves the value",
    [Arbitrary.schema(MarkdownDiagnostic)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(MarkdownDiagnostic)(value)
      const decoded = yield* S.decodeEffect(MarkdownDiagnostic)(encoded)
      assert.isTrue(S.toEquivalence(MarkdownDiagnostic)(decoded, value))
      const reencoded = yield* S.encodeEffect(MarkdownDiagnostic)(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    runs
  )
})
