/**
 * Two Box errors are equivalent when their declared fields are, and a decoded error equals the one encoded.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { BoxError } from "@beep/box/BoxError"

describe("BoxError equivalence", () => {
  it.effect(
    "treats field-equal errors as equivalent, field-different ones as distinct, and survives a round trip",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const a = BoxError.fromReason("ResponseStatus", { code: "rate_limit", status: 429 })
      const b = BoxError.fromReason("ResponseStatus", { code: "rate_limit", status: 429 })
      const c = BoxError.fromReason("ResponseStatus", { code: "not_found", status: 404 })

      assertTrue(BoxError.equivalence(a, b))
      assertFalse(BoxError.equivalence(a, c))

      const encoded = yield* BoxError.encodeEffect(a)
      const decoded = yield* BoxError.decodeUnknownEffect(encoded)
      assertTrue(BoxError.equivalence(decoded, a))
    })
  )
})
