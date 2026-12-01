/**
 * Arbitrary generation for the BetterAuthConfig schemas.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(BetterAuthSettings)("BetterAuthSettings")
generatesOnlyValid(PublicUrl)("PublicUrl")

describe("the public auth origin", () => {
  const origins = new TestSchema.Asserts(PublicUrl)

  it.effect.each(["http://app.example", "https://app.example"])("accepts the bare origin %s", (address) =>
    origins.decoding().succeedEffect(new URL(address))
  )

  // The words are this repository's own, and the refusal says them alone, with no value after them.
  it.effect.each([
    { part: "protocol", address: "ftp://app.example" },
    { part: "username", address: "https://someone@app.example" },
    { part: "password", address: "https://:password@app.example" },
    { part: "path", address: "https://app.example/accounts" },
    { part: "query", address: "https://app.example?view=accounts" },
    { part: "fragment", address: "https://app.example#accounts" },
    { part: "empty query", address: "https://app.example?" },
    { part: "empty fragment", address: "https://app.example#" }
  ])("rejects a URL with a forbidden $part, in the origin's own words", ({ address }) =>
    origins.decoding().failEffect(new URL(address), "Expected an http or https origin, such as https://app.example.com")
  )
})
