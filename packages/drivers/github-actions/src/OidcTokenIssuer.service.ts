/**
 * Issues runner OIDC tokens and reads the workflow claims they carry, for provenance.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { $I } from "./internal/identity.ts"
import { JwtPayloadFailure, payloadOf, unsignedJwt } from "./internal/jwt.ts"
import { detailText, statusText } from "./internal/messageText.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * Why an OIDC token could not be issued or read.
 *
 * **Details**
 *
 * `Unavailable`: the runner did not publish the token-service variables, which almost always means the workflow is
 * missing `permissions: id-token: write`. `RequestFailed`: the token service could not be reached or refused the
 * request. `MalformedResponse`: it answered with something that is not a token envelope. `MalformedToken`: the token
 * is not a decodable JWT. `MissingClaims`: it decoded, but without the claims a provenance statement needs.
 *
 * **Example** (Recognise an unavailable token service)
 *
 * ```ts
 * import { OidcTokenErrorReason } from "@beep/github-actions/OidcTokenIssuer"
 *
 * OidcTokenErrorReason.is.Unavailable("Unavailable") // => true
 * ```
 *
 * @see {@link OidcTokenErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OidcTokenErrorReason = LiteralKit([
  "Unavailable",
  "RequestFailed",
  "MalformedResponse",
  "MalformedToken",
  "MissingClaims"
]).pipe($I.annotate("OidcTokenErrorReason", { description: "Why an OIDC token could not be issued or read." }))

export type OidcTokenErrorReason = typeof OidcTokenErrorReason.Type

export declare namespace OidcTokenErrorReason {
  /**
   * {@link OidcTokenErrorReason} as it is encoded.
   *
   * @see {@link OidcTokenErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Unavailable" | "RequestFailed" | "MalformedResponse" | "MalformedToken" | "MissingClaims"
}

/**
 * Raised when an OIDC token cannot be issued or read.
 *
 * **Example** (Inspect an unavailable token service)
 *
 * ```ts
 * import { OidcTokenError } from "@beep/github-actions/OidcTokenIssuer"
 *
 * OidcTokenError.make({ reason: "Unavailable" }).reason // => "Unavailable"
 * ```
 *
 * @see {@link OidcTokenError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OidcTokenError extends S.TaggedError<OidcTokenError, { readonly brand: unique symbol }>(
  $I.id("OidcTokenError")
)(
  "OidcTokenError",
  {
    /** Why the token could not be issued or read. */
    reason: OidcTokenErrorReason.pipe(S.annotateKey({ description: "Why the token could not be issued or read." })),
    /** What was wrong, in one line. */
    detail: S.optionalKey(S.String).pipe(S.annotateKey({ description: "What was wrong, in one line." })),
    /** The HTTP status, when the token service answered. */
    status: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The HTTP status, when the token service answered." })
    ),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when an OIDC token cannot be issued or read." }
) {
  static readonly is = S.is(this)

  /**
   * Explains the token failure using its reason, HTTP status, and optional detail.
   *
   * **Example** (Read a malformed-token explanation)
   *
   * ```ts
   * import { OidcTokenError } from "@beep/github-actions/OidcTokenIssuer"
   *
   * OidcTokenError.make({ reason: "MalformedToken", detail: "missing payload" }).message
   * // => "The OIDC token is not a decodable JWT: missing payload"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return OidcTokenErrorReason.match(this.reason, {
      Unavailable: () =>
        "The runner published no OIDC token service; the workflow needs `permissions: id-token: write`",
      RequestFailed: () => `The OIDC token request failed${statusText(this.status)}`,
      MalformedResponse: () => "The OIDC token service answered with an unexpected shape",
      MalformedToken: () => `The OIDC token is not a decodable JWT${detailText(this.detail)}`,
      MissingClaims: () => "The OIDC token is missing claims a provenance statement needs"
    })
  }
}

export declare namespace OidcTokenError {
  /**
   * {@link OidcTokenError} as it is encoded.
   *
   * @see {@link OidcTokenError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OidcTokenError"
    readonly reason: OidcTokenErrorReason.Encoded
    readonly detail?: string
    readonly status?: number
    readonly cause?: S.Json
  }
}

/**
 * The claims a GitHub Actions OIDC token carries about the workflow that ran.
 *
 * **Details**
 *
 * The field names are GitHub's own JWT claim names, kept verbatim rather than translated to the kit's casing. They are
 * an external vocabulary (the same strings that appear in a SLSA provenance predicate and in every published example
 * of an Actions OIDC policy), and renaming them would put a translation layer between a consumer and the specification
 * they are reading.
 *
 * **Example** (Construct workflow identity claims)
 *
 * ```ts
 * import { OidcClaims } from "@beep/github-actions/OidcTokenIssuer"
 *
 * const claims = OidcClaims.make({
 *   iss: "https://token.actions.githubusercontent.com",
 *   ref: "refs/heads/main",
 *   sha: "abc123",
 *   repository: "owner/repo",
 *   event_name: "push",
 *   job_workflow_ref: "owner/repo/.github/workflows/release.yml@refs/heads/main",
 *   workflow_ref: "owner/repo/.github/workflows/ci.yml@refs/heads/main",
 *   repository_id: "1",
 *   repository_owner_id: "2",
 *   runner_environment: "github-hosted",
 *   run_id: "3",
 *   run_attempt: "1"
 * })
 * claims.repository // => "owner/repo"
 * ```
 *
 * @see {@link OidcClaims.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OidcClaims extends S.Opaque<OidcClaims, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The issuer, e.g. `https://token.actions.githubusercontent.com`. */
    iss: S.String.pipe(
      S.annotateKey({ description: "The issuer, e.g. `https://token.actions.githubusercontent.com`." })
    ),
    /** The full ref the workflow ran on. */
    ref: S.String.pipe(S.annotateKey({ description: "The full ref the workflow ran on." })),
    /** The commit. */
    sha: S.String.pipe(S.annotateKey({ description: "The commit." })),
    /** `owner/repo`. */
    repository: S.String.pipe(S.annotateKey({ description: "`owner/repo`." })),
    /** The event that triggered the run. */
    event_name: S.String.pipe(S.annotateKey({ description: "The event that triggered the run." })),
    /** The reusable-workflow ref, which is what a verifier pins against. */
    job_workflow_ref: S.String.pipe(
      S.annotateKey({ description: "The reusable-workflow ref, which is what a verifier pins against." })
    ),
    /** The calling workflow's ref. */
    workflow_ref: S.String.pipe(S.annotateKey({ description: "The calling workflow's ref." })),
    /** The numeric repository id, as a string. */
    repository_id: S.String.pipe(S.annotateKey({ description: "The numeric repository id, as a string." })),
    /** The numeric owner id, as a string. */
    repository_owner_id: S.String.pipe(S.annotateKey({ description: "The numeric owner id, as a string." })),
    /** `github-hosted` or `self-hosted`. */
    runner_environment: S.String.pipe(S.annotateKey({ description: "`github-hosted` or `self-hosted`." })),
    /** The run id, as a string. */
    run_id: S.String.pipe(S.annotateKey({ description: "The run id, as a string." })),
    /** The run attempt, as a string. */
    run_attempt: S.String.pipe(S.annotateKey({ description: "The run attempt, as a string." }))
  }).pipe(
    $I.annotate("OidcClaims", {
      description: "The claims a GitHub Actions OIDC token carries about the workflow that ran."
    })
  )
) {}

export declare namespace OidcClaims {
  /**
   * {@link OidcClaims} as it is encoded: the claims as the token's payload carries them.
   *
   * @see {@link OidcClaims} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly iss: string
    readonly ref: string
    readonly sha: string
    readonly repository: string
    readonly event_name: string
    readonly job_workflow_ref: string
    readonly workflow_ref: string
    readonly repository_id: string
    readonly repository_owner_id: string
    readonly runner_environment: string
    readonly run_id: string
    readonly run_attempt: string
  }
}

class TokenEnvelope extends S.Opaque<TokenEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(S.annotateKey({ description: "The token." })),
    count: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The count the token service reports." }))
  }).pipe($I.annotate("TokenEnvelope", { description: "What the runner's token service answers." }))
) {}

const REQUEST_TOKEN = "ACTIONS_ID_TOKEN_REQUEST_TOKEN"
const REQUEST_URL = "ACTIONS_ID_TOKEN_REQUEST_URL"

const readClaims = Effect.fn("readClaims")(function* (token: string): Effect.fn.Return<OidcClaims, OidcTokenError> {
  const decoded = yield* Effect.fromResult(payloadOf(token)).pipe(
    Effect.mapError(
      JwtPayloadFailure.match({
        Segments: (failure) => OidcTokenError.make({ reason: "MalformedToken", detail: failure.detail }),
        Payload: (failure) =>
          OidcTokenError.make({ reason: "MalformedToken", detail: failure.detail, cause: failure.cause })
      })
    )
  )
  return yield* S.decodeUnknownEffect(OidcClaims)(decoded).pipe(
    Effect.mapError((cause) => OidcTokenError.make({ reason: "MissingClaims", cause }))
  )
})

/**
 * The members of the {@link OidcTokenIssuer} service: request an ID `token` and read its decoded `claims`, both
 * failing with {@link OidcTokenError}.
 *
 * @category services
 */
export interface OidcTokenIssuerShape {
  /**
   * The token's claims, decoded.
   *
   * **Gotchas**
   *
   * The signature is deliberately not verified, for three reasons recorded so nobody "fixes" it:
   *
   * 1. The token comes from the runner's own token-service endpoint over TLS. The transport is the trust boundary, and
   *    the process asking for the token is the process that received it.
   * 2. The claims populate a provenance predicate, not a trust decision. Nothing branches on them for authorization;
   *    they are recorded as attested facts about the workflow that ran.
   * 3. Verifying would need a JWKS fetch, which turns a decode into a network call: untestable without a fixture
   *    server, and dependent on GitHub's key endpoint being reachable at attestation time.
   *
   * A consumer that needs a verified token needs a different operation with a different name and a different error
   * channel, not an option on this one.
   *
   * Claims are on the surface rather than left to the call site because that is what makes the provenance path
   * reachable in a test: a double built with {@link OidcTokenIssuer.layerFor} answers with real, decodable claims, so a
   * test cannot silently skip the path under test because the double returned a token that is not a JWT.
   */
  readonly claims: (audience?: string) => Effect.Effect<OidcClaims, OidcTokenError>
  /**
   * Request an ID token, optionally bound to an audience.
   *
   * **Details**
   *
   * Omitting the audience sends no `audience` parameter at all, matching `@actions/core.getIDToken`: the runner's
   * default audience is not the empty string.
   */
  readonly token: (audience?: string) => Effect.Effect<Redacted.Redacted<string>, OidcTokenError>
}

const withAudience = Effect.fn("withAudience")(function* (input: {
  readonly base: string
  readonly audience: string
}): Effect.fn.Return<string, OidcTokenError> {
  const parsed = yield* S.decodeEffect(S.URLFromString)(input.base).pipe(
    Effect.mapError((cause) => OidcTokenError.make({ reason: "RequestFailed", cause }))
  )
  // Keep encodeURIComponent's %20 spelling and append before the fragment.
  parsed.search = `${parsed.search}${Str.isEmpty(parsed.search) ? "?" : "&"}audience=${encodeURIComponent(input.audience)}`
  return parsed.href
})

const make = Effect.gen(function* () {
  const env = yield* ActionEnvironment
  const http = yield* HttpClient.HttpClient

  const required = (name: string): Effect.Effect<string, OidcTokenError> =>
    env.get(name).pipe(Effect.mapError(() => OidcTokenError.make({ reason: "Unavailable", detail: name })))

  /**
   * The raw JWT, before it is wrapped.
   *
   * `claims` reads this rather than unwrapping what `token` returns, so `Redacted.value` does not appear in this module
   * at all: the package's declassification invariant is that `Secret` is the only place a secret becomes a string.
   */
  const issue = Effect.fn("OidcTokenIssuer.token")(function* (
    audience?: string
  ): Effect.fn.Return<string, OidcTokenError> {
    const bearer = yield* required(REQUEST_TOKEN)
    const base = yield* required(REQUEST_URL)
    const url = P.isUndefined(audience) ? base : yield* withAudience({ base, audience })

    const response = yield* http
      .execute(HttpClientRequest.get(url).pipe(HttpClientRequest.bearerToken(bearer), HttpClientRequest.acceptJson))
      .pipe(Effect.mapError((cause) => OidcTokenError.make({ reason: "RequestFailed", cause })))

    if (response.status < 200 || response.status >= 300) {
      return yield* OidcTokenError.make({ reason: "RequestFailed", status: response.status })
    }

    const envelope = yield* HttpClientResponse.schemaBodyJson(TokenEnvelope)(response).pipe(
      Effect.mapError((cause) => OidcTokenError.make({ reason: "MalformedResponse", cause }))
    )
    return envelope.value
  })

  const token: OidcTokenIssuerShape["token"] = (audience) => Effect.map(issue(audience), Redacted.make)
  const claims: OidcTokenIssuerShape["claims"] = Effect.fn("OidcTokenIssuer.claims")(function* (
    audience?: string
  ): Effect.fn.Return<OidcClaims, OidcTokenError> {
    const raw = yield* issue(audience)
    return yield* readClaims(raw)
  })
  return OidcTokenIssuer.of({ token, claims })
})

const dies = unstubbed("OidcTokenIssuer.makeTest")

/**
 * The runner's OIDC token service.
 *
 * **Details**
 *
 * Lives here rather than with attestation because it reads `ACTIONS_ID_TOKEN_REQUEST_TOKEN` and
 * `ACTIONS_ID_TOKEN_REQUEST_URL`, which exist only when a workflow declares `permissions: id-token: write`: a fact
 * about the runner, not about signing.
 *
 * **Example** (Read the workflow reference from OIDC claims)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
 *
 * const program = Effect.flatMap(OidcTokenIssuer, (issuer) => issuer.claims("sigstore"))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class OidcTokenIssuer extends Context.Service<OidcTokenIssuer, OidcTokenIssuerShape>()(
  $I.id("OidcTokenIssuer")
) {
  /**
   * The live issuer, requesting tokens from the runner's token service.
   *
   * **Gotchas**
   *
   * Fails with {@link OidcTokenError} (`Unavailable`) at use when the workflow lacks `permissions: id-token: write`.
   *
   * **Example** (Construct the live issuer layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
   *
   * Layer.isLayer(OidcTokenIssuer.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<OidcTokenIssuer, never, ActionEnvironment | HttpClient.HttpClient> = Layer.effect(
    OidcTokenIssuer,
    make
  )

  /**
   * An unsigned JWT carrying these claims.
   *
   * **Gotchas**
   *
   * For building test doubles, and nothing else: the signature segment is a placeholder, so this token would fail any
   * verifier. It exists because a double returning a synthetic non-JWT would make the provenance path structurally
   * unreachable in a test.
   *
   * **Example** (Build an unsigned token fixture)
   *
   * ```ts
   * import * as Result from "effect/Result"
   *
   * import { OidcClaims, OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
   *
   * const claims = OidcClaims.make({
   *   iss: "https://token.actions.githubusercontent.com",
   *   ref: "refs/heads/main",
   *   sha: "abc123",
   *   repository: "owner/repo",
   *   event_name: "push",
   *   job_workflow_ref: "owner/repo/.github/workflows/release.yml@refs/heads/main",
   *   workflow_ref: "owner/repo/.github/workflows/ci.yml@refs/heads/main",
   *   repository_id: "1",
   *   repository_owner_id: "2",
   *   runner_environment: "github-hosted",
   *   run_id: "3",
   *   run_attempt: "1"
   * })
   * Result.isSuccess(OidcTokenIssuer.unsignedTokenFor(claims)) // => true
   * ```
   *
   * @category converting
   */
  static readonly unsignedTokenFor = (claims: OidcClaims): Result.Result<Redacted.Redacted<string>, S.SchemaError> =>
    S.encodeResult(OidcClaims)(claims).pipe(
      Result.flatMap((payload) => unsignedJwt({ alg: "RS256", typ: "JWT" }, payload)),
      Result.map(Redacted.make)
    )

  /**
   * A test double. Unstubbed members die rather than answering with a non-token.
   *
   * **Example** (Override token issuance in a double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
   *
   * const issuer = OidcTokenIssuer.makeTest({ token: () => Effect.succeed(Redacted.make("test-token")) })
   * issuer.token().pipe(Effect.runSync, Redacted.isRedacted) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<OidcTokenIssuerShape>): OidcTokenIssuerShape => {
    const given: Partial<OidcTokenIssuerShape> = P.isUndefined(overrides) ? {} : overrides
    const token: OidcTokenIssuerShape["token"] = P.isUndefined(given.token) ? () => dies("token") : given.token
    const claims: OidcTokenIssuerShape["claims"] = P.isUndefined(given.claims) ? () => dies("claims") : given.claims
    return { token, claims }
  }

  /**
   * {@link OidcTokenIssuer.makeTest} behind a `Layer`.
   *
   * **Example** (Construct the test issuer layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
   *
   * Layer.isLayer(OidcTokenIssuer.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<OidcTokenIssuerShape>): Layer.Layer<OidcTokenIssuer> =>
    Layer.sync(OidcTokenIssuer, () => {
      const shape = OidcTokenIssuer.makeTest(overrides)
      const token: OidcTokenIssuerShape["token"] = shape.token
      const claims: OidcTokenIssuerShape["claims"] = shape.claims
      return OidcTokenIssuer.of({ token, claims })
    })

  /**
   * A double that answers with these claims, consistently on both members.
   *
   * **Details**
   *
   * `token()` returns a real decodable JWT built from the same claims `claims()` returns, so a consumer that decodes
   * the token itself and a consumer that asks the service both see the same thing. A double whose two members can
   * disagree is how a test proves a path works while production takes the other one. Claims that cannot be framed as
   * a JWT make `token()` fail with `MalformedToken`.
   *
   * **Example** (Read claims from a consistent issuer double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { OidcClaims, OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
   *
   * const claims = OidcClaims.make({
   *   iss: "https://token.actions.githubusercontent.com",
   *   ref: "refs/heads/main",
   *   sha: "abc123",
   *   repository: "owner/repo",
   *   event_name: "push",
   *   job_workflow_ref: "owner/repo/.github/workflows/release.yml@refs/heads/main",
   *   workflow_ref: "owner/repo/.github/workflows/ci.yml@refs/heads/main",
   *   repository_id: "1",
   *   repository_owner_id: "2",
   *   runner_environment: "github-hosted",
   *   run_id: "3",
   *   run_attempt: "1"
   * })
   * const program = Effect.flatMap(OidcTokenIssuer, (issuer) => issuer.claims())
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(OidcTokenIssuer.layerFor(claims))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task).repository // => "owner/repo"
   * ```
   *
   * @category layers
   */
  static readonly layerFor = (given: OidcClaims): Layer.Layer<OidcTokenIssuer> =>
    Layer.sync(OidcTokenIssuer, () => {
      const token: OidcTokenIssuerShape["token"] = Effect.fn("OidcTokenIssuer.token")(() =>
        Effect.fromResult(OidcTokenIssuer.unsignedTokenFor(given)).pipe(
          Effect.mapError((cause) => OidcTokenError.make({ reason: "MalformedToken", cause }))
        )
      )
      const claims: OidcTokenIssuerShape["claims"] = Effect.fn("OidcTokenIssuer.claims")(() => Effect.succeed(given))
      return OidcTokenIssuer.of({ token, claims })
    })
}
