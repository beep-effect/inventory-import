/**
 * The shared cache takes all three settings or none and names any missing settings in declaration order.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { CacheVariable, IncompleteCacheSettings, cacheSettingsOf } from "@beep/infra/TurboCache"

const api = "https://cache.example"
const partial = S.Literals(["001", "010", "011", "100", "101", "110"])

describe("the shared cache's settings", () => {
  it("all three are written as given", () => {
    assertSuccess(
      cacheSettingsOf({ api: O.some(api), read: O.some("read"), write: O.some("write") }),
      O.some({ api, read: "read", write: "write" })
    )
  })

  it("none is no cache", () => {
    assertSuccess(cacheSettingsOf({ api: O.none(), read: O.none<string>(), write: O.none<string>() }), O.none())
  })

  it.each(partial.literals)("names missing variables for settings mask %s", (mask) => {
    const [apiVar, readVar, writeVar] = CacheVariable.literals
    const [hasApi, hasRead, hasWrite] = mask
    const stopped = cacheSettingsOf({
      api: hasApi === "1" ? O.some(api) : O.none(),
      read: hasRead === "1" ? O.some("read") : O.none(),
      write: hasWrite === "1" ? O.some("write") : O.none()
    })
    const missing = {
      "001": [apiVar, readVar],
      "010": [apiVar, writeVar],
      "011": [apiVar],
      "100": [readVar, writeVar],
      "101": [readVar],
      "110": [writeVar]
    } satisfies Record<(typeof partial.literals)[number], IncompleteCacheSettings.Encoded["missing"]>
    const expected = missing[mask]
    assertFailure(stopped, IncompleteCacheSettings.make({ missing: expected }))
    expect(stopped.failure.message).toContain(
      `${A.join(expected, ", ")} ${expected.length === 1 ? "is" : "are"} not set`
    )
    expect(stopped.failure.message).toContain("packages/infra/env/op.env.local")
  })

  const schema = new TestSchema.Asserts(IncompleteCacheSettings.fields.missing)

  it("generates valid missing-name tuples", () => {
    schema.arbitrary().verifyGeneration()
  })

  it.each([
    { input: [] },
    { input: CacheVariable.literals },
    { input: ["TURBO_CACHE_API", "TURBO_CACHE_API"] },
    { input: ["UNRELATED"] }
  ])("refuses the missing-name list %j", ({ input }) => {
    assertNone(S.decodeUnknownOption(IncompleteCacheSettings.fields.missing)(input))
  })
})
