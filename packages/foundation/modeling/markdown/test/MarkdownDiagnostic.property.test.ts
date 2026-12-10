import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { MarkdownDiagnostic, MarkdownParseErrorCode } from "@beep/markdown/MarkdownDiagnostic"

import { fcRuns } from "./support/fcRuns.ts"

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

describe("MarkdownDiagnostic schema property floor", () => {
  roundTrips({ name: "MarkdownParseErrorCode", schema: MarkdownParseErrorCode })
  roundTrips({ name: "MarkdownDiagnostic", schema: MarkdownDiagnostic })
})
