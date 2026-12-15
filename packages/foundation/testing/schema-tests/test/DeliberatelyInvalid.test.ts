/**
 * `deliberatelyInvalid` hands back the very value it was given, under the type the test names, so a runtime check
 * sees exactly what the test meant to send.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as S from "effect/Schema"

import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"

describe("@beep/schema-tests/DeliberatelyInvalid", () => {
  it("returns the value it was given", () => {
    assertTrue(S.is(S.Literal("three"))(deliberatelyInvalid<number>("three")))
  })

  it("lets a test send a guard a value its type forbids", () => {
    assertFalse(S.is(S.Number)(deliberatelyInvalid<number>("42")))
  })

  it("passes undefined through", () => {
    assert.isUndefined(deliberatelyInvalid<string>(undefined))
  })
})
