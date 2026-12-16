import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

import { OidcTokenError, OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

describe("OidcTokenIssuer coverage: messages and the unstubbed double", () => {
  it("every token error explains its reason with optional status and detail", () => {
    assert.strictEqual(
      OidcTokenError.make({ reason: "Unavailable" }).message,
      "The runner published no OIDC token service; the workflow needs `permissions: id-token: write`"
    )
    assert.strictEqual(OidcTokenError.make({ reason: "RequestFailed" }).message, "The OIDC token request failed")
    assert.strictEqual(
      OidcTokenError.make({ reason: "RequestFailed", status: 401 }).message,
      "The OIDC token request failed with status 401"
    )
    assert.strictEqual(
      OidcTokenError.make({ reason: "MalformedResponse" }).message,
      "The OIDC token service answered with an unexpected shape"
    )
    assert.strictEqual(
      OidcTokenError.make({ reason: "MalformedToken" }).message,
      "The OIDC token is not a decodable JWT"
    )
    assert.strictEqual(
      OidcTokenError.make({ reason: "MalformedToken", detail: "bad payload" }).message,
      "The OIDC token is not a decodable JWT: bad payload"
    )
    assert.strictEqual(
      OidcTokenError.make({ reason: "MissingClaims" }).message,
      "The OIDC token is missing claims a provenance statement needs"
    )
  })

  it.layer(OidcTokenIssuer.layerTest(), { timeout: "5 seconds" })((it) => {
    it.effect(
      "unstubbed claims die naming the missing override",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OidcTokenIssuer> {
        const issuer = yield* OidcTokenIssuer
        const exit = yield* Effect.exit(issuer.claims())
        assertExitFailure(
          exit,
          Cause.die(
            UnstubbedMemberError.make({
              message: "OidcTokenIssuer.makeTest: claims() was called but not stubbed — pass a `claims` override."
            })
          )
        )
      })
    )
  })
})
