/**
 * Arbitrary generation for the BetterAuthConfig schemas.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(BetterAuthSettings)("BetterAuthSettings")
generatesOnlyValid(PublicUrl)("PublicUrl")

describe("the public auth origin", () => {
  const decode = S.decodeUnknownResult(PublicUrl)

  it.each(["http://app.example", "https://app.example"])("accepts the bare origin %s", (address) => {
    const url = new URL(address)
    assertSuccess(decode(url), url)
  })

  it.each([
    ["protocol", "ftp://app.example"],
    ["username", "https://someone@app.example"],
    ["password", "https://:password@app.example"],
    ["path", "https://app.example/accounts"],
    ["query", "https://app.example?view=accounts"],
    ["fragment", "https://app.example#accounts"]
  ])("rejects a URL with a forbidden %s", (_, address) => {
    expect(Result.isFailure(decode(new URL(address)))).toBe(true)
  })
})
