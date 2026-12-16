import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { OidcClaims, OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
import { UnknownValue } from "@beep/schema/Wire"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

const TOKEN_ENV = {
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "runner-bearer",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.actions.example/?api-version=2.0"
}

const CLAIMS = OidcClaims.make({
  iss: "https://token.actions.githubusercontent.com",
  ref: "refs/heads/main",
  sha: "0000000000000000000000000000000000000000",
  repository: "acme/example",
  event_name: "push",
  job_workflow_ref: "acme/example/.github/workflows/release.yml@refs/heads/main",
  workflow_ref: "acme/example/.github/workflows/release.yml@refs/heads/main",
  repository_id: "1",
  repository_owner_id: "2",
  runner_environment: "github-hosted",
  run_id: "3",
  run_attempt: "1"
})

const jsonText = (value: unknown): string => Result.getOrThrow(UnknownValue.FromJson.encodeResult(value))

const signedJwt = (input: { readonly claims: unknown; readonly signature: string }): string => {
  const segment = (value: unknown): string => Base64Url.encode(jsonText(value))
  return `${segment({ alg: "RS256", typ: "JWT" })}.${segment(input.claims)}.${input.signature}`
}

const jwtFor = (claims: unknown): string => signedJwt({ claims, signature: "sig" })

/** The middle segment of a token: its base64url payload. */
const payloadSegmentOf = (token: string): string => O.getOrThrow(A.get(Str.split(token, "."), 1))

const json = (body: unknown): Response =>
  new Response(jsonText(body), { status: 200, headers: { "content-type": "application/json" } })

const live = (input: { readonly fake: HttpClient.HttpClient; readonly env: Readonly<Record<string, string>> }) =>
  OidcTokenIssuer.layer.pipe(
    Layer.provide(
      Layer.mergeAll(ActionEnvironment.layerTest(input.env), Layer.succeed(HttpClient.HttpClient, input.fake))
    )
  )

/** A client that answers every request with a fresh response from `respond`. */
const answering = (respond: () => Response): HttpClient.HttpClient =>
  HttpClient.make((request) => Effect.sync(() => HttpClientResponse.fromWeb(request, respond())))

/** A client whose transport fails every request, as a reset connection does. */
const unreachable = (cause: string): HttpClient.HttpClient =>
  HttpClient.make((request) =>
    Effect.fail(new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request, cause }) }))
  )

/** A client that records each request's URL and answers with a token for {@link CLAIMS}. */
const recording = (seen: Array<string>): HttpClient.HttpClient =>
  HttpClient.make((request, url) =>
    Effect.sync(() => {
      seen.push(url.toString())
      return HttpClientResponse.fromWeb(request, json({ value: jwtFor(CLAIMS) }))
    })
  )

describe("OidcTokenIssuer", () => {
  describe("requesting a token", () => {
    const placements: ReadonlyArray<readonly [base: string, expected: string]> = [
      ["https://token.actions.example/", "https://token.actions.example/?audience=sigstore"],
      ["https://token.actions.example/#runner", "https://token.actions.example/?audience=sigstore#runner"],
      [
        "https://token.actions.example/?api-version=2.0#runner",
        "https://token.actions.example/?api-version=2.0&audience=sigstore#runner"
      ]
    ]
    for (const [base, expected] of placements) {
      const seen: Array<string> = []
      it.layer(live({ fake: recording(seen), env: { ...TOKEN_ENV, ACTIONS_ID_TOKEN_REQUEST_URL: base } }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          `places the audience in the query for ${base}`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            yield* (yield* OidcTokenIssuer).token("sigstore")
            assert.deepStrictEqual(seen, [expected])
          })
        )
      })
    }

    {
      const seen: Array<{ readonly url: string; readonly authorization: string | null }> = []
      const fake = HttpClient.make((request, url) =>
        Effect.sync(() => {
          seen.push({
            url: url.toString(),
            authorization: Headers.get(request.headers, "authorization").pipe(O.getOrNull)
          })
          return HttpClientResponse.fromWeb(request, json({ value: jwtFor(CLAIMS) }))
        })
      )

      it.layer(live({ fake, env: TOKEN_ENV }), { timeout: "30 seconds" })((it) => {
        it.effect(
          "authenticates with the runner's bearer token",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            const token = yield* (yield* OidcTokenIssuer).token()

            assert.strictEqual(seen[0]?.authorization, "Bearer runner-bearer")
            assert.strictEqual(seen[0]?.url, TOKEN_ENV.ACTIONS_ID_TOKEN_REQUEST_URL)
            assert.include(Redacted.value(token), ".")
          })
        )
      })
    }

    {
      const seen: Array<string> = []
      it.layer(live({ fake: recording(seen), env: TOKEN_ENV }), { timeout: "30 seconds" })((it) => {
        it.effect(
          "appends the audience with & because the runner's url already has a query",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            yield* (yield* OidcTokenIssuer).token("sigstore")

            assert.strictEqual(
              seen[0],
              `${TOKEN_ENV.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=sigstore`,
              "a ? would start a second query string, and the runner would bind the token to the wrong audience or none"
            )
          })
        )
      })
    }

    {
      const seen: Array<string> = []
      it.layer(live({ fake: recording(seen), env: TOKEN_ENV }), { timeout: "30 seconds" })((it) => {
        it.effect(
          "url-encodes an audience that needs it",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            yield* (yield* OidcTokenIssuer).token("https://example.test/a b")
            assert.include(A.join(seen, "\n"), "audience=https%3A%2F%2Fexample.test%2Fa%20b")
          })
        )
      })
    }

    {
      const seen: Array<string> = []
      it.layer(live({ fake: recording(seen), env: TOKEN_ENV }), { timeout: "30 seconds" })((it) => {
        it.effect(
          "sends no audience parameter at all when none is asked for",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            yield* (yield* OidcTokenIssuer).token()
            assert.notInclude(
              A.join(seen, "\n"),
              "audience",
              "the runner's default audience is not the empty string, so an audience= parameter changes the token"
            )
          })
        )
      })
    }
  })

  describe("failure paths", () => {
    {
      const seen: Array<string> = []
      it.layer(live({ fake: recording(seen), env: { ...TOKEN_ENV, ACTIONS_ID_TOKEN_REQUEST_URL: "not a URL" } }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          "an invalid audience request URL fails typed before any request",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            const error = yield* OidcTokenIssuer.pipe(
              Effect.flatMap((issuer) => issuer.token("sigstore")),
              Effect.flip
            )
            assert.strictEqual(error.reason, "RequestFailed")
            assert.isDefined(error.cause)
            assert.deepStrictEqual(seen, [])
          })
        )
      })
    }

    it.layer(live({ fake: answering(() => json({ value: jwtFor(CLAIMS) })), env: {} }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed when the workflow did not grant id-token: write",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.token()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "Unavailable")
          assert.include(error.message, "id-token: write")
        })
      )
    })

    it.layer(live({ fake: answering(() => new Response("nope", { status: 403 })), env: TOKEN_ENV }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed on a non-2xx status, carrying it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.token()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "RequestFailed")
          assert.strictEqual(error.status, 403)
        })
      )
    })

    it.layer(live({ fake: unreachable("connection reset"), env: TOKEN_ENV }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed when the transport itself fails",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.token()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "RequestFailed")
        })
      )
    })

    it.layer(live({ fake: answering(() => json({ token: "wrong-key" })), env: TOKEN_ENV }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed when the envelope is the wrong shape",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.token()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "MalformedResponse")
        })
      )
    })

    it.layer(live({ fake: answering(() => json({ value: "not-a-jwt" })), env: TOKEN_ENV }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed when the token is not a three-segment JWT",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.claims()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "MalformedToken")
          assert.include(error.message, "three segments")
        })
      )
    })

    it.layer(live({ fake: answering(() => json({ value: "aaa.!!!not-base64!!!.ccc" })), env: TOKEN_ENV }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed when the payload is not base64url JSON",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.claims()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "MalformedToken")
        })
      )
    })

    it.layer(
      live({
        fake: answering(() => json({ value: jwtFor({ iss: "https://x", ref: "main" }) })),
        env: TOKEN_ENV
      }),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "fails typed when the claims a provenance statement needs are absent",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const error = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.claims()),
            Effect.flip
          )
          assert.strictEqual(error.reason, "MissingClaims")
        })
      )
    })
  })

  describe("claims", () => {
    it.layer(
      live({
        fake: answering(() => json({ value: signedJwt({ claims: CLAIMS, signature: "not-a-real-signature" }) })),
        env: TOKEN_ENV
      }),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "decodes the runner's claims without verifying the signature",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const claims = yield* (yield* OidcTokenIssuer).claims()
          assert.deepStrictEqual(claims, CLAIMS)
        })
      )
    })

    {
      const urlSafe = OidcClaims.make(Struct.assign(CLAIMS, { ref: "refs/heads/~~~??>>>" }))
      const token = jwtFor(urlSafe)

      it.layer(live({ fake: answering(() => json({ value: token })), env: TOKEN_ENV }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          "decodes a payload whose base64url alphabet differs from base64",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            assert.match(
              payloadSegmentOf(token),
              /[-_]/,
              "real tokens hit - and _ constantly; a corpus without them passes a decoder that rejects them"
            )
            const claims = yield* (yield* OidcTokenIssuer).claims()
            assert.strictEqual(claims.ref, "refs/heads/~~~??>>>")
          })
        )
      })
    }

    {
      const padded = OidcClaims.make(Struct.assign(CLAIMS, { run_id: "31415926535" }))

      it.layer(live({ fake: answering(() => json({ value: jwtFor(padded) })), env: TOKEN_ENV }), {
        timeout: "30 seconds"
      })((it) => {
        it.effect(
          "decodes a payload whose base64url needs padding",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
            const claims = yield* (yield* OidcTokenIssuer).claims()
            assert.strictEqual(
              claims.run_id,
              "31415926535",
              "lengths off a multiple of four are the common case; a padding-demanding decoder fails most tokens"
            )
          })
        )
      })
    }
  })

  describe("test doubles", () => {
    it.layer(OidcTokenIssuer.layerFor(CLAIMS), { timeout: "30 seconds" })((it) => {
      it.effect(
        "layerFor makes the provenance path reachable: the token really decodes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const issuer = yield* OidcTokenIssuer
          const token = yield* issuer.token()
          const payload = token.pipe(Redacted.value, payloadSegmentOf, Base64Url.decodeString, Result.getOrThrow)
          const decoded = UnknownValue.FromJson.decodeUnknownResult(payload).pipe(
            Result.getOrThrow,
            S.decodeUnknownResult(OidcClaims),
            Result.getOrThrow
          )
          assert.strictEqual(
            decoded.job_workflow_ref,
            CLAIMS.job_workflow_ref,
            "a provenance builder decodes the token itself and must get the claims the service reports"
          )
          const claims = yield* issuer.claims()
          assert.deepStrictEqual(claims, CLAIMS)
        })
      )
    })

    it.layer(OidcTokenIssuer.layerTest(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "an unstubbed member dies loudly",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OidcTokenIssuer> {
          const exit = yield* OidcTokenIssuer.pipe(
            Effect.flatMap((issuer) => issuer.token()),
            Effect.exit
          )
          assertExitFailure(
            exit,
            Cause.die(
              UnstubbedMemberError.make({
                message: "OidcTokenIssuer.makeTest: token() was called but not stubbed — pass a `token` override."
              })
            )
          )
        })
      )
    })
  })
})
