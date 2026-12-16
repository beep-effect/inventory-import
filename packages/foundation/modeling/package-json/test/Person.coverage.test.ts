import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { Person } from "@beep/package-json/Person"

describe("hand-built person encoding", () => {
  it.effect(
    "includes a URL when no remembered object is available",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const value = Person.make({ name: "Ada", url: "https://ada.dev" })
      const encoded = yield* Person.schema.encodeEffect(value)
      assert.deepStrictEqual(encoded, { name: "Ada", url: "https://ada.dev" })
    })
  )
})
