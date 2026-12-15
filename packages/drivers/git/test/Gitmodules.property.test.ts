import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { GitmodulesParseError } from "@beep/git/Gitmodules"
import { Gitmodules, GitmodulesDecodeError, GitmodulesEntry } from "@beep/git/Gitmodules"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("Gitmodules property floor", () => {
  roundTrips({ name: "GitmodulesEntry", schema: GitmodulesEntry })
  roundTrips({ name: "GitmodulesDecodeError", schema: GitmodulesDecodeError })
  roundTrips({ name: "Gitmodules", schema: Gitmodules })
  roundTrips({ name: "Gitmodules.FromString", schema: Gitmodules.FromString })

  it.effect.prop(
    "canonical formatting is idempotent and parse/stringify preserves typed fields",
    [Arbitrary.schema(Gitmodules)],
    Effect.fnUntraced(function* ([modules]): Effect.fn.Return<void, GitmodulesParseError> {
      const equivalent = S.toEquivalence(Gitmodules)
      const text = modules.stringify()
      const parsed = yield* Gitmodules.parse(text)
      assertTrue(equivalent(parsed, modules))
      const formatted = parsed.stringify()
      const reparsed = yield* Gitmodules.parse(formatted)
      assertTrue(equivalent(reparsed, parsed))
      assert.strictEqual(reparsed.stringify(), formatted)
      assert.strictEqual(formatted, text)
      assert.deepStrictEqual(Gitmodules.parseResult(text), Gitmodules.parseResult(formatted))
    }),
    runs
  )
})
