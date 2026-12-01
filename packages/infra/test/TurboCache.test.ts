/**
 * The shared cache takes all three settings or none and names any missing settings in declaration order.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { CacheVariable, IncompleteCacheSettings, cacheSettingsOf } from "@beep/infra/TurboCache"

const api = "https://cache.example"
const [apiVar, readVar, writeVar] = CacheVariable.literals

/** Each way the three settings can be given in part, and the variables the stop then names. */
const partial: ReadonlyArray<{
  readonly name: string
  readonly api: O.Option<string>
  readonly read: O.Option<string>
  readonly write: O.Option<string>
  readonly missing: IncompleteCacheSettings.Encoded["missing"]
  readonly clause: string
}> = [
  {
    name: "write only",
    api: O.none(),
    read: O.none(),
    write: O.some("write"),
    missing: [apiVar, readVar],
    clause: "TURBO_CACHE_API, TURBO_CACHE_READ_TOKEN are not set"
  },
  {
    name: "read only",
    api: O.none(),
    read: O.some("read"),
    write: O.none(),
    missing: [apiVar, writeVar],
    clause: "TURBO_CACHE_API, TURBO_CACHE_WRITE_TOKEN are not set"
  },
  {
    name: "read and write only",
    api: O.none(),
    read: O.some("read"),
    write: O.some("write"),
    missing: [apiVar],
    clause: "TURBO_CACHE_API is not set"
  },
  {
    name: "address only",
    api: O.some(api),
    read: O.none(),
    write: O.none(),
    missing: [readVar, writeVar],
    clause: "TURBO_CACHE_READ_TOKEN, TURBO_CACHE_WRITE_TOKEN are not set"
  },
  {
    name: "address and write only",
    api: O.some(api),
    read: O.none(),
    write: O.some("write"),
    missing: [readVar],
    clause: "TURBO_CACHE_READ_TOKEN is not set"
  },
  {
    name: "address and read only",
    api: O.some(api),
    read: O.some("read"),
    write: O.none(),
    missing: [writeVar],
    clause: "TURBO_CACHE_WRITE_TOKEN is not set"
  }
]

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

  it.each(partial)("names the missing variables when given $name", ({ api, read, write, missing, clause }) => {
    const stopped = cacheSettingsOf({ api, read, write })
    assertFailure(stopped, IncompleteCacheSettings.make({ missing }))
    expect(stopped.failure.message).toContain(clause)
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
