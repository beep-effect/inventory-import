/**
 * The one refusal schema a recording's `refusals.json` and a guarded test's `guard-refusals.json` share.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { GuardRefusal } from "../src/GuardRefusal.schema.ts"

it.effect(
  "writes each refusal's method, address and reason as readable JSON",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const text = yield* GuardRefusal.ListJson.encodeEffect([
      GuardRefusal.make({ method: "POST", url: "https://fixture.test/records", reason: "A write is refused" })
    ])
    expect(text).toBe(
      '[\n  {\n    "method": "POST",\n    "url": "https://fixture.test/records",\n    "reason": "A write is refused"\n  }\n]'
    )
  })
)
