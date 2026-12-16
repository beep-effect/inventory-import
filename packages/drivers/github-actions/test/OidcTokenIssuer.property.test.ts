import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { OidcClaims, OidcTokenError, OidcTokenErrorReason, OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { UnknownValue } from "@beep/schema/Wire"

import { fcRuns } from "./support/fcRuns.ts"

describe("OidcTokenIssuer schema property floor", () => {
  roundTrips({ name: "OidcTokenError", schema: OidcTokenError })
  roundTrips({ name: "OidcTokenErrorReason", schema: OidcTokenErrorReason })
  roundTrips({ name: "OidcClaims", schema: OidcClaims })
})

const echoAudience = HttpClient.make((request, url) =>
  UnknownValue.FromJson.encodeEffect({ value: url.searchParams.get("audience") }).pipe(
    Effect.orDie,
    Effect.map((body) =>
      HttpClientResponse.fromWeb(request, new Response(body, { headers: { "content-type": "application/json" } }))
    )
  )
)

const live = OidcTokenIssuer.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActionEnvironment.layerTest({
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: "test",
        ACTIONS_ID_TOKEN_REQUEST_URL: "https://oidc.test/?v=1"
      }),
      Layer.succeed(HttpClient.HttpClient, echoAudience)
    )
  )
)

const unsigned = (claims: OidcClaims): string =>
  OidcTokenIssuer.unsignedTokenFor(claims).pipe(Result.getOrThrow, Redacted.value)

it.layer(live, { timeout: "5 seconds" })((it) => {
  it.effect.prop(
    "unsigned JWTs retain every workflow claim through issue/parse/reissue/parse",
    [Arbitrary.schema(OidcClaims)],
    Effect.fnUntraced(function* ([claims]): Effect.fn.Return<void, OidcTokenError, OidcTokenIssuer> {
      const issuer = yield* OidcTokenIssuer
      const serialized = unsigned(claims)
      const parsed = yield* issuer.claims(serialized)
      assert.isTrue(S.toEquivalence(OidcClaims)(parsed, claims))
      const formatted = unsigned(parsed)
      assert.strictEqual(formatted, serialized)
      const reparsed = yield* issuer.claims(formatted)
      assert.isTrue(S.toEquivalence(OidcClaims)(reparsed, parsed))
      assert.strictEqual(unsigned(reparsed), formatted)
    }),
    { arbitrary: fcRuns(100) }
  )
})
