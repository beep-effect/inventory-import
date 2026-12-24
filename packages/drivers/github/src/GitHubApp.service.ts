/**
 * GitHub App authentication: minting, revoking and identifying installation tokens, and a client layer that
 * authenticates as an app installation.
 *
 * **Details**
 *
 * This is the only module in the package that imports a JWT signer, so a consumer that already holds a token imports
 * `GitHubClient` and never links it. The option and credential records here are service options rather than wire
 * data: their functions and `Redacted` values keep the encoded side equal to the decoded side, and every member takes
 * the plain `Encoded` shape.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import githubAppJwt from "universal-github-app-jwt"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient, makeClientShape } from "./GitHubClient.service.ts"
import { GitHubError, GitHubErrorKind } from "./GitHubError.rules.ts"
import type { GraphQLDocument } from "./GraphQL.schema.ts"
import { GitHubGraphQlError } from "./GraphQL.schema.ts"
import { RateLimitCredential, RetryPolicySchema } from "./Resilience.service.ts"
import type * as Rest from "./Rest.schema.ts"
import type { FetchFunction } from "./Rest.schema.ts"
import { PageOptions, RequestSettings } from "./Rest.schema.ts"
import type { TokenPermissionError } from "./TokenPermissions.schema.ts"
import { PermissionLevel, TokenPermissions } from "./TokenPermissions.schema.ts"
import { $I } from "./internal/identity.ts"
import { numericId } from "./internal/ids.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

const DEFAULT_SKEW = Duration.seconds(60)

const MAX_REFRESH_SKEW = Duration.minutes(30)

const refreshSkewWithinCeiling = (skew: Duration.Duration): boolean =>
  Duration.isGreaterThanOrEqualTo(skew, Duration.zero) && Duration.isLessThan(skew, MAX_REFRESH_SKEW)

/**
 * Which step of GitHub App authentication failed.
 *
 * **Example** (Recognise a JWT failure)
 *
 * ```ts
 * import { GitHubAppErrorKind } from "@beep/github/GitHubApp"
 *
 * GitHubAppErrorKind.is.Jwt("Jwt") // => true
 * ```
 *
 * @see {@link GitHubAppErrorKind.Encoded} for the input alternatives including `"Jwt"` and `"Request"`
 * @category models
 */
export const GitHubAppErrorKind = LiteralKit(["Jwt", "Request", "Token", "Revoke", "Identity", "Installation"]).pipe(
  $I.annotate("GitHubAppErrorKind", { description: "Which step of GitHub App authentication failed." })
)

export type GitHubAppErrorKind = typeof GitHubAppErrorKind.Type

export declare namespace GitHubAppErrorKind {
  /**
   * {@link GitHubAppErrorKind} as it is encoded.
   *
   * @see {@link GitHubAppErrorKind} for the schema that distinguishes the cases including `"Jwt"` and `"Request"`
   * @category models
   */
  export type Encoded = "Jwt" | "Request" | "Token" | "Revoke" | "Identity" | "Installation"
}

const stepWord = (kind: GitHubAppErrorKind): string =>
  GitHubAppErrorKind.match(kind, {
    Jwt: () => "jwt",
    Request: () => "request",
    Token: () => "token",
    Revoke: () => "revoke",
    Identity: () => "identity",
    Installation: () => "installation"
  })

/**
 * What `GitHubAppError.of` records besides the step: the reason, and the failure behind it when there is one.
 *
 * @category models
 */
export interface GitHubAppErrorDetails {
  /** Human-readable cause. */
  readonly reason: string
  /** The underlying failure, when there is one. */
  readonly cause?: unknown
}

/**
 * A GitHub App call failed.
 *
 * **Details**
 *
 * Distinct from `GitHubError` because "I could not obtain credentials" and "the API call failed" are different
 * problems with different fixes: the first is a misconfigured app, a wrong private key or a missing installation; the
 * second is the request that used the credentials. `kind: "Request"` is raised before any call is made: the
 * {@link TokenRequest} itself was invalid, such as naming repositories by both name and id.
 *
 * **Example** (Describe a credential failure)
 *
 * ```ts
 * import { GitHubAppError } from "@beep/github/GitHubApp"
 *
 * GitHubAppError.make({ kind: "Jwt", reason: "invalid key" }).message // => "GitHub App jwt failed: invalid key"
 * ```
 *
 * @see {@link GitHubAppError.Encoded} for the `_tag`, `kind`, `reason` and `cause` fields
 * @category errors
 */
export class GitHubAppError extends S.TaggedError<GitHubAppError, { readonly brand: unique symbol }>(
  $I.id("GitHubAppError")
)(
  "GitHubAppError",
  {
    /** Which step failed. */
    kind: GitHubAppErrorKind.pipe(S.annotateKey({ description: "Which step failed." })),
    /** Human-readable cause. */
    reason: S.String.pipe(S.annotateKey({ description: "Human-readable cause." })),
    /** The underlying failure, when there is one. */
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying failure, when there is one." }))
  },
  { description: "A GitHub App call failed." }
) {
  /**
   * Formats the failed authentication step and its human-readable cause.
   *
   * **Example** (Read the formatted app failure)
   *
   * ```ts
   * import { GitHubAppError } from "@beep/github/GitHubApp"
   *
   * GitHubAppError.make({ kind: "Token", reason: "missing installation" }).message
   * // => "GitHub App token failed: missing installation"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `GitHub App ${stepWord(this.kind)} failed: ${this.reason}`
  }

  /**
   * Constructs a failure for one GitHub App authentication step.
   *
   * **Details**
   *
   * Data-first `of(kind, details)`; data-last `of(details)(kind)`.
   *
   * @category constructors
   */
  static readonly of: {
    /**
     * Data-first: the step and what went wrong in one call.
     *
     * **Example** (Construct an app failure)
     *
     * ```ts
     * import { GitHubAppError } from "@beep/github/GitHubApp"
     *
     * GitHubAppError.of("Token", { reason: "missing installation" }).kind // => "Token"
     * ```
     */
    (kind: GitHubAppErrorKind, details: GitHubAppErrorDetails): GitHubAppError
    /**
     * Data-last: what went wrong first, then the step.
     *
     * **Example** (Construct an app failure for a step given last)
     *
     * ```ts
     * import { GitHubAppError } from "@beep/github/GitHubApp"
     *
     * GitHubAppError.of({ reason: "bad" })("Jwt").message // => "GitHub App jwt failed: bad"
     * ```
     */
    (details: GitHubAppErrorDetails): (kind: GitHubAppErrorKind) => GitHubAppError
  } = dual(2, (kind: GitHubAppErrorKind, details: GitHubAppErrorDetails): GitHubAppError =>
    GitHubAppError.make({
      kind,
      reason: details.reason,
      ...O.getSomesStruct({ cause: O.fromUndefinedOr(details.cause) })
    })
  )
}

export declare namespace GitHubAppError {
  /**
   * {@link GitHubAppError} as it is encoded.
   *
   * @see {@link GitHubAppError} for the schema that checks the `_tag`, `kind`, `reason` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitHubAppError"
    readonly kind: GitHubAppErrorKind.Encoded
    readonly reason: string
    readonly cause?: S.Json
  }
}

const AppCredentialsFields = {
  appId: S.String.pipe(S.annotateKey({ description: "The app id or client id." })),
  privateKey: S.Redacted(S.String).pipe(S.annotateKey({ description: "The app's private key, in PEM." }))
}

/**
 * The credentials that identify a GitHub App.
 *
 * **Details**
 *
 * `appId` accepts either the numeric app id or the newer client id: GitHub accepts both as the JWT issuer, and this
 * package does not care which you use. The private key stays `Redacted` on both sides of the schema, so the members
 * that take credentials accept {@link AppCredentials.Encoded} and a caller passes an object literal.
 *
 * **Gotchas**
 *
 * A PKCS#1 private key (an `RSA PRIVATE KEY` PEM block, which is what github.com hands you) is converted to PKCS#8
 * automatically on Node. Without `node:crypto` it fails with a {@link GitHubAppError} of `kind: "Jwt"`.
 * Convert the key once with `openssl pkcs8 -topk8 -inform PEM -outform PEM -nocrypt`. The JWT signer
 * requires this format, matching `@octokit/auth-app`'s.
 *
 * **Example** (Describe app credentials)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 *
 * import { AppCredentials } from "@beep/github/GitHubApp"
 *
 * AppCredentials.make({ appId: "12345", privateKey: Redacted.make("example PEM") }).appId // => "12345"
 * ```
 *
 * @see {@link AppCredentials.Encoded} for the `appId` and `privateKey` fields
 * @category models
 */
export class AppCredentials extends S.Opaque<AppCredentials, { readonly brand: unique symbol }>()(
  S.Struct(AppCredentialsFields).pipe(
    $I.annotate("AppCredentials", { description: "The credentials that identify a GitHub App." })
  )
) {}

export declare namespace AppCredentials {
  /**
   * {@link AppCredentials} as it is encoded: the plain, unbranded credentials every app member accepts.
   *
   * @see {@link AppCredentials} for the schema that checks the `appId` and `privateKey` fields
   * @category models
   */
  export interface Encoded {
    readonly appId: string
    readonly privateKey: Redacted.Redacted<string>
  }
}

/**
 * A permission name as GitHub spells it in an installation token request.
 *
 * **Details**
 *
 * Lowercase snake_case, such as `contents`, `pull_requests` or `checks`. Any well-formed name is accepted rather than
 * a closed list, because GitHub adds permissions over time and the app's own settings, not this package, decide which
 * ones an installation can be narrowed to.
 *
 * **Example** (Validate a permission name)
 *
 * ```ts
 * import { PermissionName } from "@beep/github/GitHubApp"
 *
 * PermissionName.is("pull_requests") // => true
 * PermissionName.is("Pull-Requests") // => false
 * ```
 *
 * @see {@link PermissionName.Encoded} for the lowercase permission key with optional digits and underscores
 * @category models
 */
export const PermissionName = S.NonEmptyString.check(S.isPattern(/^[a-z][a-z0-9_]*$/u)).pipe(
  $I.annotate("PermissionName", {
    description: "A permission name as GitHub spells it in an installation token request."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type PermissionName = typeof PermissionName.Type

export declare namespace PermissionName {
  /**
   * {@link PermissionName} as it is encoded.
   *
   * @see {@link PermissionName} for the schema that checks the lowercase permission key with optional digits and underscores
   * @category models
   */
  export type Encoded = string
}

// Checked by a filter over the whole map: `S.Record` does not run a refined key schema against incoming keys, so a
// `PermissionName` key schema would let a misspelled permission through.
const RequestedPermissions = S.Record(S.String, PermissionLevel)
  .check(
    S.makeFilter(
      (permissions) => {
        const names = R.keys(permissions)
        const misspelled = A.filter(names, (name) => !PermissionName.is(name))
        return A.map(misspelled, (name) => ({
          path: [name],
          issue: `${name} is not a permission name as GitHub spells it`
        }))
      },
      {
        title: "Requested permission names",
        description: "Every key is a lowercase snake_case permission name as GitHub spells it."
      }
    )
  )
  .pipe(
    $I.annotate("RequestedPermissions", {
      description: "The permissions a token request narrows to, keyed as GitHub spells them."
    })
  )

/**
 * A repository name without its owner, as the `access_tokens` body wants it.
 *
 * **Details**
 *
 * The owner is implied by the installation, so `repositories: ["beep-effect"]` is right and
 * `["beep-effect/beep-effect"]` is rejected here instead of as a 422 from GitHub.
 *
 * **Example** (Reject an owner-qualified name)
 *
 * ```ts
 * import { RepositoryName } from "@beep/github/GitHubApp"
 *
 * RepositoryName.is("beep-effect") // => true
 * RepositoryName.is("beep-effect/beep-effect") // => false
 * ```
 *
 * @see {@link RepositoryName.Encoded} for the repository segment without slashes or whitespace
 * @category models
 */
export const RepositoryName = S.NonEmptyString.check(S.isPattern(/^[^/\s]+$/u)).pipe(
  $I.annotate("RepositoryName", {
    description: "A repository name without its owner, as the `access_tokens` body wants it."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type RepositoryName = typeof RepositoryName.Type

export declare namespace RepositoryName {
  /**
   * {@link RepositoryName} as it is encoded.
   *
   * @see {@link RepositoryName} for the schema that checks the repository segment without slashes or whitespace
   * @category models
   */
  export type Encoded = string
}

/**
 * What to mint an installation token for.
 *
 * **Details**
 *
 * The {@link AppCredentials} and how to find the installation. Discovery from `owner` costs a JWT mint plus a
 * paginated walk of `GET /app/installations`, so supplying `installationId` is strictly cheaper. When both are
 * omitted and the app has exactly one installation, that one is used; with several, the failure names them.
 *
 * `permissions`, `repositories` and `repositoryIds` narrow the token below what the installation holds. They become
 * the JSON body of the `access_tokens` request, spelled as GitHub spells them (`repository_ids`); when none is given
 * no body is sent at all. GitHub accepts repositories by name or by id but not both, so a request naming both fails
 * before any call is made. GitHub may still grant less than asked; compare the `permissions` on
 * {@link InstallationToken} with {@link assertPermissions} to fail closed.
 *
 * **Example** (Request a token narrowed to one repository)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 *
 * import { TokenRequest } from "@beep/github/GitHubApp"
 *
 * const request = TokenRequest.make({
 *   appId: "12345",
 *   privateKey: Redacted.make("example PEM"),
 *   installationId: 42,
 *   repositories: ["beep-effect"],
 *   permissions: { checks: "write", contents: "read" }
 * })
 * request.repositories // => ["beep-effect"]
 * ```
 *
 * @see {@link TokenRequest.Encoded} for the app credentials, installation selector and optional scope
 * @category models
 */
export class TokenRequest extends S.Opaque<TokenRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AppCredentialsFields,
    /** The installation. Discovered from `owner` when omitted. */
    installationId: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "The installation. Discovered from `owner` when omitted." })
    ),
    /** The account whose installation to use, when `installationId` is omitted. */
    owner: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The account whose installation to use, when `installationId` is omitted." })
    ),
    /** Permissions to narrow the token to, by GitHub's names. GitHub may grant less. */
    permissions: S.optionalKey(RequestedPermissions).pipe(
      S.annotateKey({ description: "Permissions to narrow the token to, by GitHub's names. GitHub may grant less." })
    ),
    /** Repositories to narrow the token to, by name without owner. Exclusive with `repositoryIds`. */
    repositories: RepositoryName.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Repositories to narrow the token to, by name without owner. Exclusive with `repositoryIds`."
      })
    ),
    /** Repositories to narrow the token to, by numeric id. Exclusive with `repositories`. */
    repositoryIds: S.Int.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Repositories to narrow the token to, by numeric id. Exclusive with `repositories`."
      })
    )
  })
    .check(
      S.makeFilter((request) => P.isUndefined(request.repositories) || P.isUndefined(request.repositoryIds), {
        title: "Token request repository selector",
        description: "GitHub accepts repositories by name or by id in one request, never both.",
        expected: "repositories or repositoryIds, not both"
      })
    )
    .pipe($I.annotate("TokenRequest", { description: "What to mint an installation token for." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace TokenRequest {
  /**
   * {@link TokenRequest} as it is encoded: the plain, unbranded request `token`, `scopedToken` and `clientLayer`
   * accept.
   *
   * @see {@link TokenRequest} for the schema that checks the app credentials, installation selector and optional scope
   * @category models
   */
  export interface Encoded extends AppCredentials.Encoded {
    readonly installationId?: number
    readonly owner?: string
    readonly permissions?: { readonly [name: string]: PermissionLevel.Encoded }
    readonly repositories?: ReadonlyArray<RepositoryName.Encoded>
    readonly repositoryIds?: ReadonlyArray<number>
  }
}

/**
 * The moment an expiry is judged at, and how early a token counts as spent.
 *
 * @category models
 */
export interface TokenExpiryCheck {
  /** The current time, in epoch milliseconds. */
  readonly nowMillis: number
  /** How long before its stated expiry a token is treated as spent. One minute when omitted. */
  readonly skew?: Duration.Duration
}

/**
 * An installation access token and what GitHub said about it.
 *
 * **Details**
 *
 * Encodable on purpose. A GitHub Actions step persists one across the `pre`/`main`/`post` process boundary through
 * `GITHUB_STATE`, and encoding produces JSON with the token as a plain string and `expiresAt` as an ISO instant. A
 * `Redacted` cannot survive serialization by design, so masking the encoded value is the caller's job: Actions calls
 * `::add-mask::`.
 *
 * **Example** (Read installation metadata)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as Redacted from "effect/Redacted"
 *
 * import { InstallationToken } from "@beep/github/GitHubApp"
 *
 * const token = InstallationToken.make({
 *   token: Redacted.make("example-token"),
 *   expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
 *   installationId: 42,
 *   permissions: {},
 *   appSlug: "my-app"
 * })
 * token.installationId // => 42
 * ```
 *
 * @see {@link InstallationToken.Encoded} for fields such as `token` and `expiresAt`
 * @category models
 */
export class InstallationToken extends S.Class<InstallationToken, { readonly brand: unique symbol }>(
  $I.id("InstallationToken")
)(
  {
    /** The token. Decodes to `Redacted`, encodes back to the raw string. */
    token: S.RedactedFromValue(S.String).pipe(
      S.annotateKey({ description: "The token. Decodes to `Redacted`, encodes back to the raw string." })
    ),
    /** When GitHub will stop accepting it, about an hour out. */
    expiresAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When GitHub will stop accepting it, about an hour out." })
    ),
    /** The installation it is scoped to. */
    installationId: S.Int.pipe(S.annotateKey({ description: "The installation it is scoped to." })),
    /** The permissions GitHub actually granted, which may be narrower than requested. */
    permissions: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The permissions GitHub actually granted, which may be narrower than requested." })
    ),
    /** The app's slug, when identity was resolved. */
    appSlug: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The app's slug, when identity was resolved." })
    ),
    /** The app's bot user id, when identity was resolved. */
    appUserId: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "The app's bot user id, when identity was resolved." })
    ),
    /** The app's display name, when identity was resolved. */
    appName: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The app's display name, when identity was resolved." })
    )
  },
  { description: "An installation access token and what GitHub said about it." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Whether this token is spent, `skew` before its stated expiry.
   *
   * **Details**
   *
   * `skew` defaults to one minute, so a token is treated as spent slightly early rather than answering 401
   * mid-request.
   *
   * **Example** (Check the default expiry margin)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Redacted from "effect/Redacted"
   *
   * import { InstallationToken } from "@beep/github/GitHubApp"
   *
   * const token = InstallationToken.make({
   *   token: Redacted.make("example-token"),
   *   expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
   *   installationId: 42,
   *   permissions: {}
   * })
   * token.isExpired({ nowMillis: Date.parse("2029-12-31T23:59:30.000Z") }) // => true
   * ```
   *
   * @category predicates
   */
  isExpired(check: TokenExpiryCheck): boolean {
    const skew = P.isUndefined(check.skew) ? DEFAULT_SKEW : check.skew
    return this.expiresAt.pipe(
      DateTime.subtractDuration(skew),
      DateTime.isLessThanOrEqualTo(DateTime.makeUnsafe(check.nowMillis))
    )
  }

  /**
   * The committer identity a commit made with this token should carry.
   *
   * **Example** (Derive the token committer)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Redacted from "effect/Redacted"
   *
   * import { InstallationToken } from "@beep/github/GitHubApp"
   *
   * const token = InstallationToken.make({
   *   token: Redacted.make("example-token"),
   *   expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
   *   installationId: 42,
   *   permissions: {},
   *   appSlug: "my-app"
   * })
   * token.botIdentity().name // => "my-app[bot]"
   * ```
   *
   * @category getters
   */
  botIdentity(): BotIdentity {
    return P.isUndefined(this.appSlug)
      ? BotIdentity.githubActions
      : BotIdentity.forApp({
          appSlug: this.appSlug,
          ...O.getSomesStruct({ appUserId: O.fromUndefinedOr(this.appUserId) })
        })
  }
}

export declare namespace InstallationToken {
  /**
   * {@link InstallationToken} as it is encoded: the JSON a process boundary carries.
   *
   * @see {@link InstallationToken} for the schema that checks fields such as `token` and `expiresAt`
   * @category models
   */
  export interface Encoded {
    readonly token: string
    readonly expiresAt: string
    readonly installationId: number
    readonly permissions: { readonly [name: string]: string }
    readonly appSlug?: string
    readonly appUserId?: number
    readonly appName?: string
  }
}

/**
 * Fail closed when GitHub granted less than `required`.
 *
 * **Details**
 *
 * A down-scoped {@link TokenRequest} is a ceiling, not a floor: GitHub silently intersects what was asked with what
 * the installation holds, and the result lands in `InstallationToken.permissions`. This reads that map through
 * `TokenPermissions.fromGitHub` and fails with `TokenPermissionError { kind: "Insufficient" }` unless every required
 * permission is held at least at the level asked for. It passes the token through on success so it composes after
 * `GitHubApp.token`. Use `TokenPermissions.assertExact` directly when a broader grant is also a misconfiguration.
 *
 * @category combinators
 */
export const assertPermissions: {
  /**
   * Data-first: the token and what it must hold in one call.
   *
   * **Example** (Reject a token GitHub narrowed below what was required)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { InstallationToken, assertPermissions } from "@beep/github/GitHubApp"
   *
   * const token = InstallationToken.make({
   *   token: Redacted.make("example-token"),
   *   expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
   *   installationId: 42,
   *   permissions: { contents: "read" }
   * })
   * assertPermissions(token, { contents: "write" }).pipe(Effect.flip, Effect.runSync).message
   * // => "token is missing contents:write"
   * ```
   */
  (
    token: InstallationToken,
    required: R.ReadonlyRecord<string, PermissionLevel>
  ): Effect.Effect<InstallationToken, TokenPermissionError>
  /**
   * Data-last: what the token must hold first, then the token.
   *
   * **Example** (Pass a token that holds what is required)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { InstallationToken, assertPermissions } from "@beep/github/GitHubApp"
   *
   * const token = InstallationToken.make({
   *   token: Redacted.make("example-token"),
   *   expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
   *   installationId: 42,
   *   permissions: { contents: "write" }
   * })
   * Effect.runSync(assertPermissions({ contents: "read" })(token)).installationId // => 42
   * ```
   */
  (
    required: R.ReadonlyRecord<string, PermissionLevel>
  ): (token: InstallationToken) => Effect.Effect<InstallationToken, TokenPermissionError>
} = dual(
  2,
  (
    token: InstallationToken,
    required: R.ReadonlyRecord<string, PermissionLevel>
  ): Effect.Effect<InstallationToken, TokenPermissionError> =>
    TokenPermissions.fromGitHub(token.permissions).assertSufficient(required).pipe(Effect.as(token))
)

const CommitEmail = S.String.check(S.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)).pipe(
  $I.annotate("CommitEmail", { description: "A git author address." })
)

/**
 * Who a bot commits as.
 *
 * **Details**
 *
 * A **pure class**, not a `GitHubApp` service member: a synchronous method on the service shape would be required in
 * every double and would silently degrade every partial double to a full implementation. Get one from
 * `botIdentity` on {@link InstallationToken} or {@link AppIdentity}.
 *
 * **Example** (Identify the Actions bot)
 *
 * ```ts
 * import { BotIdentity } from "@beep/github/GitHubApp"
 *
 * BotIdentity.githubActions.name // => "github-actions[bot]"
 * ```
 *
 * @see {@link BotIdentity.Encoded} for the `name` and `email` fields
 * @category models
 */
export class BotIdentity extends S.Class<BotIdentity, { readonly brand: unique symbol }>($I.id("BotIdentity"))(
  {
    /** The git author/committer name, e.g. `"my-app[bot]"`. */
    name: S.String.pipe(S.annotateKey({ description: 'The git author/committer name, e.g. `"my-app[bot]"`.' })),
    /** The no-reply address GitHub attributes to that account. */
    email: CommitEmail.pipe(S.annotateKey({ description: "The no-reply address GitHub attributes to that account." }))
  },
  { description: "Who a bot commits as." }
) {
  /**
   * The identity for an app, given whatever of its identity is known.
   *
   * **Example** (Build an app bot address)
   *
   * ```ts
   * import { BotIdentity } from "@beep/github/GitHubApp"
   *
   * BotIdentity.forApp({ appSlug: "my-app", appUserId: 123 }).email // => "123+my-app[bot]@users.noreply.github.com"
   * ```
   *
   * @category constructors
   */
  static forApp(source: { readonly appSlug: string; readonly appUserId?: number | undefined }): BotIdentity {
    const name = `${source.appSlug}[bot]`
    return BotIdentity.make({
      name,
      email: P.isUndefined(source.appUserId)
        ? `${name}@users.noreply.github.com`
        : `${source.appUserId}+${name}@users.noreply.github.com`
    })
  }

  /**
   * The well-known identity of the `github-actions` bot.
   *
   * **Example** (Read the Actions bot email)
   *
   * ```ts
   * import { BotIdentity } from "@beep/github/GitHubApp"
   *
   * BotIdentity.githubActions.email // => "41898282+github-actions[bot]@users.noreply.github.com"
   * ```
   *
   * @category constants
   */
  static readonly githubActions: BotIdentity = BotIdentity.make({
    name: "github-actions[bot]",
    email: "41898282+github-actions[bot]@users.noreply.github.com"
  })

  /**
   * The DCO sign-off trailer for this identity.
   *
   * **Details**
   *
   * `Signed-off-by: name <email>`: DCO 1.1's fixed casing and spacing, with only the email in angle brackets,
   * rendered by the type that owns the data. Commits created through the Git Data API bypass `git commit -s`, so no
   * porcelain adds the trailer, and a hand-built one that is subtly wrong fails late as a red DCO check on someone
   * else's pull request. Whether a missing identity falls back to {@link BotIdentity.githubActions} stays the
   * caller's policy.
   *
   * **Example** (Render a DCO trailer)
   *
   * ```ts
   * import { BotIdentity } from "@beep/github/GitHubApp"
   *
   * BotIdentity.forApp({ appSlug: "my-app" }).signoff
   * // => "Signed-off-by: my-app[bot] <my-app[bot]@users.noreply.github.com>"
   * ```
   *
   * @category formatting
   */
  get signoff(): string {
    return `Signed-off-by: ${this.name} <${this.email}>`
  }
}

export declare namespace BotIdentity {
  /**
   * {@link BotIdentity} as it is encoded.
   *
   * @see {@link BotIdentity} for the schema that checks the `name` and `email` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly email: string
  }
}

/**
 * What GitHub knows about the app itself.
 *
 * **Example** (Construct app identity metadata)
 *
 * ```ts
 * import { AppIdentity } from "@beep/github/GitHubApp"
 *
 * AppIdentity.make({ slug: "my-app", name: "My App" }).slug // => "my-app"
 * ```
 *
 * @see {@link AppIdentity.Encoded} for the `slug`, `name` and `userId` fields
 * @category models
 */
export class AppIdentity extends S.Class<AppIdentity, { readonly brand: unique symbol }>($I.id("AppIdentity"))(
  {
    /** The URL slug, e.g. `"my-app"`. */
    slug: S.String.pipe(S.annotateKey({ description: 'The URL slug, e.g. `"my-app"`.' })),
    /** The display name. */
    name: S.String.pipe(S.annotateKey({ description: "The display name." })),
    /** The bot user's numeric id, when it could be resolved. */
    userId: S.optionalKey(S.Int).pipe(
      S.annotateKey({ description: "The bot user's numeric id, when it could be resolved." })
    )
  },
  { description: "What GitHub knows about the app itself." }
) {
  static readonly decodeEffect = S.decodeEffect(this)

  /**
   * The committer identity for this app.
   *
   * **Example** (Derive the app committer name)
   *
   * ```ts
   * import { AppIdentity } from "@beep/github/GitHubApp"
   *
   * AppIdentity.make({ slug: "my-app", name: "My App" }).botIdentity().name // => "my-app[bot]"
   * ```
   *
   * @category getters
   */
  botIdentity(): BotIdentity {
    return BotIdentity.forApp({
      appSlug: this.slug,
      ...O.getSomesStruct({ appUserId: O.fromUndefinedOr(this.userId) })
    })
  }
}

export declare namespace AppIdentity {
  /**
   * {@link AppIdentity} as it is encoded.
   *
   * @see {@link AppIdentity} for the schema that checks the `slug`, `name` and `userId` fields
   * @category models
   */
  export interface Encoded {
    readonly slug: string
    readonly name: string
    readonly userId?: number
  }
}

/**
 * One installation of the app.
 *
 * **Example** (Identify an installation)
 *
 * ```ts
 * import { Installation } from "@beep/github/GitHubApp"
 *
 * Installation.make({ id: 42, account: "my-org" }).account // => "my-org"
 * ```
 *
 * @see {@link Installation.Encoded} for the `id` and `account` fields
 * @category models
 */
export class Installation extends S.Opaque<Installation, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The installation id, which is what a token is minted against. */
    id: S.Int.pipe(S.annotateKey({ description: "The installation id, which is what a token is minted against." })),
    /** The account the app is installed on, when GitHub reported one. */
    account: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The account the app is installed on, when GitHub reported one." })
    )
  }).pipe($I.annotate("Installation", { description: "One installation of the app." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace Installation {
  /**
   * {@link Installation} as it is encoded.
   *
   * @see {@link Installation} for the schema that checks the `id` and `account` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly account?: string
  }
}

/**
 * Transport settings for the app's own API calls.
 *
 * **Details**
 *
 * Service options rather than wire data: `fetch` is a function and `retry` a constructed policy, so every field's
 * encoded side equals its decoded side and the layers take {@link GitHubAppOptions.Encoded}.
 * The `refreshSkew` setting defaults to one minute and must stay under thirty minutes.
 *
 * **Example** (Disable retries for app calls)
 *
 * ```ts
 * import { GitHubAppOptions } from "@beep/github/GitHubApp"
 *
 * GitHubAppOptions.make({ retry: "Off" }).retry // => "Off"
 * ```
 *
 * @see {@link GitHubAppOptions.Encoded} for fields such as `baseUrl` and `fetch`
 * @category models
 */
export class GitHubAppOptions extends S.Opaque<GitHubAppOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...RequestSettings.fields,
    /** Retry behavior for the app's own calls. */
    retry: S.optionalKey(S.Union([RetryPolicySchema, S.Literal("Off")])).pipe(
      S.annotateKey({ description: "Retry behavior for the app's own calls." })
    ),
    /** How long before expiry `clientLayer` re-mints its token. Defaults to one minute; under thirty minutes. */
    refreshSkew: S.optionalKey(
      S.Duration.check(
        S.makeFilter((skew) => refreshSkewWithinCeiling(skew), {
          title: "Refresh skew ceiling",
          description:
            "Installation tokens live one hour; the skew must stay under thirty minutes. A skew at or past half the lifetime re-mints, revoking the previous token, on nearly every call, which can 401 a concurrent request still holding the old client.",
          expected: "a refresh skew of at least zero and under thirty minutes"
        })
      )
    ).pipe(
      S.annotateKey({
        description:
          "How long before expiry `clientLayer` re-mints its token. Defaults to one minute; must stay under thirty minutes."
      })
    )
  }).pipe($I.annotate("GitHubAppOptions", { description: "Transport settings for the app's own API calls." }))
) {
  static readonly is = S.is(this)
}

export declare namespace GitHubAppOptions {
  /**
   * {@link GitHubAppOptions} as it is encoded: the plain, unbranded settings the app layers accept.
   *
   * @see {@link GitHubAppOptions} for the schema that checks fields such as `baseUrl` and `fetch`
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly fetch?: FetchFunction.Encoded
    readonly retry?: RetryPolicySchema.Encoded | "Off"
    readonly userAgent?: string
    readonly budgetLabel?: string
    readonly refreshSkew?: Duration.Duration
  }
}

/**
 * The app-authentication surface.
 *
 * **Details**
 *
 * Every member is a function returning an `Effect`, so a partial double stays partial. `installations` takes
 * credentials rather than being an `Effect`-valued property because the credentials are per-call, not per-layer.
 *
 * @category services
 */
export interface GitHubAppShape {
  /**
   * Resolve the app's slug, name and bot user id.
   *
   * **Gotchas**
   *
   * Supply `installationToken` when you have one: `GET /users/{slug}[bot]` rejects an app JWT, so without it the
   * lookup runs unauthenticated at GitHub's 60-requests-per-hour-per-IP limit.
   */
  readonly identity: (
    request: AppCredentials.Encoded & { readonly installationToken?: Redacted.Redacted<string> | undefined }
  ) => Effect.Effect<AppIdentity, GitHubAppError>
  /** Every installation of the app. */
  readonly installations: (
    credentials: AppCredentials.Encoded
  ) => Effect.Effect<ReadonlyArray<Installation>, GitHubAppError>
  /** Revoke a token now. */
  readonly revoke: (token: Redacted.Redacted<string>) => Effect.Effect<void, GitHubAppError>
  /**
   * Mint a token that is revoked, best-effort, when the scope closes.
   *
   * **Details**
   *
   * Mints through `token` and releases through `revoke`.
   */
  readonly scopedToken: (request: TokenRequest.Encoded) => Effect.Effect<InstallationToken, GitHubAppError, Scope.Scope>
  /**
   * Mint an installation token.
   *
   * **Details**
   *
   * `installationId` is used when given; otherwise the installation is discovered from `owner`, or from the app's
   * only installation. `permissions`, `repositories` and `repositoryIds` are sent as the `access_tokens` body; the
   * request is validated first and an invalid one fails with `kind: "Request"` before any call is made.
   */
  readonly token: (request: TokenRequest.Encoded) => Effect.Effect<InstallationToken, GitHubAppError>
}

type Restore = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>

type Observer = (credential: Redacted.Redacted<string>) => Effect.Effect<void>

const observeNothing: Observer = () => Effect.void

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubApp" }))

class GitHubAppInstallationResponse extends S.Opaque<
  GitHubAppInstallationResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    id: S.Union([S.Finite, S.BigInt]),
    account: S.Struct({ login: S.optionalKey(S.String) }).pipe(S.NullOr, S.optionalKey)
  }).pipe($I.annotate("GitHubAppInstallationResponse", { description: "Selected GitHub installation fields." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class GitHubAppIdentityResponse extends S.Opaque<GitHubAppIdentityResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    slug: S.String.pipe(S.NullOr, S.optionalKey),
    name: S.String
  }).pipe($I.annotate("GitHubAppIdentityResponse", { description: "Selected GitHub App identity fields." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class GitHubAppBotResponse extends S.Opaque<GitHubAppBotResponse, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.Union([S.Finite, S.BigInt]) }).pipe(
    $I.annotate("GitHubAppBotResponse", { description: "The GitHub App bot identifier." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class GitHubAppObservedCredential extends S.Opaque<GitHubAppObservedCredential, { readonly brand: unique symbol }>()(
  S.Struct({ token: S.RedactedFromValue(S.String) }).pipe(
    $I.annotate("GitHubAppObservedCredential", { description: "A received credential that can be revoked." })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

class GitHubAppTokenResponse extends S.Opaque<GitHubAppTokenResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.RedactedFromValue(S.String),
    expires_at: S.DateTimeUtcFromString,
    permissions: S.optionalKey(S.Unknown)
  }).pipe($I.annotate("GitHubAppTokenResponse", { description: "Selected installation-token response fields." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const LoginKey = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LoginKey", {
    description: "A GitHub login folded to lower case, so two casings of one login compare equal."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const appFailure =
  (kind: GitHubAppErrorKind) =>
  (failure: GitHubError): GitHubAppError =>
    GitHubAppError.of(kind, { reason: failure.reason, cause: failure })

const decodeFailure =
  (kind: GitHubAppErrorKind) =>
  (failure: S.SchemaError): GitHubAppError =>
    GitHubAppError.of(kind, { reason: `GitHub returned an unexpected ${stepWord(kind)} payload`, cause: failure })

const mintJwt = (credentials: AppCredentials.Encoded): Effect.Effect<Redacted.Redacted<string>, GitHubAppError> =>
  Effect.tryPromise({
    try: () => githubAppJwt({ id: credentials.appId, privateKey: Redacted.value(credentials.privateKey) }),
    catch: (failure) =>
      GitHubAppError.of(GitHubAppErrorKind.Enum.Jwt, {
        reason: P.isError(failure) ? failure.message : "could not sign the app JWT",
        cause: failure
      })
  }).pipe(Effect.map((signed) => Redacted.make(signed.token)))

const asApp: {
  (
    options: GitHubAppOptions.Encoded
  ): (credentials: AppCredentials.Encoded) => Effect.Effect<GitHubClientShape, GitHubAppError>
  (
    credentials: AppCredentials.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.Effect<GitHubClientShape, GitHubAppError>
} = dual(
  2,
  (
    credentials: AppCredentials.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.Effect<GitHubClientShape, GitHubAppError> =>
    Effect.flatMap(mintJwt(credentials), (jwt) =>
      makeClientShape({ ...options, token: jwt, credential: RateLimitCredential.Enum.AppJwt })
    )
)

const asBearer: {
  (
    options: GitHubAppOptions.Encoded
  ): (token: Redacted.Redacted<string> | undefined) => Effect.Effect<GitHubClientShape>
  (token: Redacted.Redacted<string> | undefined, options: GitHubAppOptions.Encoded): Effect.Effect<GitHubClientShape>
} = dual(
  2,
  (token: Redacted.Redacted<string> | undefined, options: GitHubAppOptions.Encoded): Effect.Effect<GitHubClientShape> =>
    makeClientShape({ ...options, token: P.isUndefined(token) ? Redacted.make("") : token })
)

const validateRequest = (raw: TokenRequest.Encoded): Effect.Effect<TokenRequest, GitHubAppError> =>
  TokenRequest.decodeEffect(raw).pipe(
    Effect.mapError((failure) =>
      GitHubAppError.of(GitHubAppErrorKind.Enum.Request, {
        reason: `invalid token request: ${failure.message}`,
        cause: failure
      })
    )
  )

const accessTokenBody = (request: TokenRequest.Encoded) =>
  O.getSomesStruct({
    permissions: O.fromUndefinedOr(request.permissions),
    repositories: O.fromUndefinedOr(request.repositories),
    repository_ids: O.fromUndefinedOr(request.repositoryIds)
  })

const normalizePermissions = (raw: unknown): Record<string, string> => {
  if (P.isObject(raw)) return R.filter(raw, P.isString)
  const entries = A.isArray(raw) ? A.map(raw, (value, index): readonly [string, unknown] => [`${index}`, value]) : []
  const granted = A.filter(entries, (entry): entry is readonly [string, string] => P.isString(entry[1]))
  return R.fromEntries(granted)
}

const decodeInstallation = Effect.fnUntraced(
  function* (entry: unknown): Effect.fn.Return<Installation, S.SchemaError> {
    const wire = yield* GitHubAppInstallationResponse.decodeUnknownEffect(entry)
    return yield* Installation.decodeEffect({
      id: numericId(wire.id),
      ...O.getSomesStruct({ account: O.fromNullishOr(wire.account?.login) })
    })
  },
  Effect.mapError(decodeFailure(GitHubAppErrorKind.Enum.Installation))
)

const listInstallations: {
  (
    options: GitHubAppOptions.Encoded
  ): (credentials: AppCredentials.Encoded) => Effect.Effect<ReadonlyArray<Installation>, GitHubAppError>
  (
    credentials: AppCredentials.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.Effect<ReadonlyArray<Installation>, GitHubAppError>
} = dual(
  2,
  Effect.fn("GitHubApp.installations")(function* (
    credentials: AppCredentials.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.fn.Return<ReadonlyArray<Installation>, GitHubAppError> {
    const client = yield* asApp(credentials, options)
    const raw = yield* client
      .paginate("GET /app/installations", {}, PageOptions.all)
      .pipe(Effect.mapError(appFailure(GitHubAppErrorKind.Enum.Installation)))
    return yield* Effect.forEach(raw, decodeInstallation, { concurrency: 1 })
  })
)

const installationFailure = (reason: string): Effect.Effect<never, GitHubAppError> =>
  Effect.fail(GitHubAppError.of(GitHubAppErrorKind.Enum.Installation, { reason }))

const installedOn = (all: ReadonlyArray<Installation>): string => {
  const names = A.map(all, (entry) => (P.isUndefined(entry.account) ? `${entry.id}` : entry.account))
  const joined = A.join(names, ", ")
  return Str.isEmpty(joined) ? "nothing" : joined
}

/**
 * The installations an app has, and the account whose installation is wanted.
 */
interface InstallationChoice {
  readonly all: ReadonlyArray<Installation>
  readonly owner: string
}

const installationFor = (choice: InstallationChoice): Effect.Effect<number, GitHubAppError> => {
  const wanted = LoginKey.decodeOption(choice.owner)
  const found = A.findFirst(choice.all, (entry) =>
    O.exists(O.fromUndefinedOr(entry.account), (account) =>
      O.exists(LoginKey.decodeOption(account), (key) => O.exists(wanted, (target) => key === target))
    )
  )
  return O.match(found, {
    onNone: () =>
      installationFailure(`the app is not installed on ${choice.owner} (installed on: ${installedOn(choice.all)})`),
    onSome: (entry) => Effect.succeed(entry.id)
  })
}

const soleInstallation = (all: ReadonlyArray<Installation>): Effect.Effect<number, GitHubAppError> => {
  if (A.isReadonlyArrayEmpty(all)) {
    return installationFailure("the app has no installations")
  }
  const only = A.head(all)
  return A.length(all) === 1 && O.isSome(only)
    ? Effect.succeed(only.value.id)
    : installationFailure(`the app has ${A.length(all)} installations; pass installationId or owner`)
}

const resolveInstallationId: {
  (options: GitHubAppOptions.Encoded): (request: TokenRequest.Encoded) => Effect.Effect<number, GitHubAppError>
  (request: TokenRequest.Encoded, options: GitHubAppOptions.Encoded): Effect.Effect<number, GitHubAppError>
} = dual(
  2,
  (request: TokenRequest.Encoded, options: GitHubAppOptions.Encoded): Effect.Effect<number, GitHubAppError> => {
    if (P.isNotUndefined(request.installationId)) {
      return Effect.succeed(request.installationId)
    }
    const owner = request.owner
    return Effect.flatMap(listInstallations(request, options), (all) =>
      P.isUndefined(owner) ? soleInstallation(all) : installationFor({ all, owner })
    )
  }
)

/**
 * What a mint response was, and the installation it was minted for.
 */
interface MintedReply {
  readonly minted: unknown
  readonly installationId: number
}

const decodeMinted = Effect.fnUntraced(
  function* (reply: MintedReply): Effect.fn.Return<InstallationToken, S.SchemaError> {
    const wire = yield* GitHubAppTokenResponse.decodeUnknownEffect(reply.minted)
    return InstallationToken.make({
      token: wire.token,
      expiresAt: wire.expires_at,
      installationId: reply.installationId,
      permissions: normalizePermissions(wire.permissions)
    })
  },
  Effect.mapError(decodeFailure(GitHubAppErrorKind.Enum.Token))
)

/**
 * The settings a mint runs with, and who is told the moment a credential is received.
 */
interface TokenMinting {
  readonly options: GitHubAppOptions.Encoded
  readonly observe: Observer
}

// A minted token is owned under an uninterruptible mask until it can be revoked: interruptibility is restored only
// around the HTTP waits, and once a response arrives its string `token` is handed to the observer while still masked,
// even if the rest of the payload fails decoding. An interrupt between receiving a credential and recording it would
// leave a live token nobody revokes.
const mintToken: {
  (minting: TokenMinting): (request: TokenRequest.Encoded) => Effect.Effect<InstallationToken, GitHubAppError>
  (request: TokenRequest.Encoded, minting: TokenMinting): Effect.Effect<InstallationToken, GitHubAppError>
} = dual(
  2,
  Effect.fn("GitHubApp.token")(function* (
    raw: TokenRequest.Encoded,
    minting: TokenMinting
  ): Effect.fn.Return<InstallationToken, GitHubAppError> {
    return yield* Effect.uninterruptibleMask(
      Effect.fnUntraced(function* (restore: Restore): Effect.fn.Return<InstallationToken, GitHubAppError> {
        const request = yield* restore(validateRequest(raw))
        const installationId = yield* restore(resolveInstallationId(request, minting.options))
        const client = yield* restore(asApp(request, minting.options))
        const minted = yield* restore(
          client
            .requestDecoded(
              "POST /app/installations/{installation_id}/access_tokens",
              { installation_id: installationId, ...accessTokenBody(request) },
              S.Unknown
            )
            .pipe(Effect.mapError(appFailure(GitHubAppErrorKind.Enum.Token)))
        )
        const observed = GitHubAppObservedCredential.decodeUnknownOption(minted)
        if (O.isSome(observed)) {
          yield* minting.observe(observed.value.token)
        }
        return yield* restore(decodeMinted({ minted, installationId }))
      })
    )
  })
)

const revokeToken: {
  (options: GitHubAppOptions.Encoded): (token: Redacted.Redacted<string>) => Effect.Effect<void, GitHubAppError>
  (token: Redacted.Redacted<string>, options: GitHubAppOptions.Encoded): Effect.Effect<void, GitHubAppError>
} = dual(
  2,
  Effect.fn("GitHubApp.revoke")(function* (
    token: Redacted.Redacted<string>,
    options: GitHubAppOptions.Encoded
  ): Effect.fn.Return<void, GitHubAppError> {
    const client = yield* asBearer(token, options)
    yield* client
      .request("DELETE /installation/token", {})
      .pipe(Effect.mapError(appFailure(GitHubAppErrorKind.Enum.Revoke)))
  })
)

const botIdOf = (user: O.Option<unknown>): Effect.Effect<O.Option<number>, GitHubAppError> =>
  O.match(user, {
    onNone: () => Effect.succeedNone,
    onSome: (found) =>
      GitHubAppBotResponse.decodeUnknownEffect(found).pipe(
        Effect.mapBoth({
          onSuccess: (bot) => O.some(numericId(bot.id)),
          onFailure: decodeFailure(GitHubAppErrorKind.Enum.Identity)
        })
      )
  })

const resolveIdentity: {
  (
    options: GitHubAppOptions.Encoded
  ): (
    request: AppCredentials.Encoded & { readonly installationToken?: Redacted.Redacted<string> | undefined }
  ) => Effect.Effect<AppIdentity, GitHubAppError>
  (
    request: AppCredentials.Encoded & { readonly installationToken?: Redacted.Redacted<string> | undefined },
    options: GitHubAppOptions.Encoded
  ): Effect.Effect<AppIdentity, GitHubAppError>
} = dual(
  2,
  Effect.fn("GitHubApp.identity")(function* (
    request: AppCredentials.Encoded & { readonly installationToken?: Redacted.Redacted<string> | undefined },
    options: GitHubAppOptions.Encoded
  ): Effect.fn.Return<AppIdentity, GitHubAppError> {
    const appClient = yield* asApp(request, options)
    const app = yield* appClient
      .request("GET /app", {})
      .pipe(Effect.mapError(appFailure(GitHubAppErrorKind.Enum.Identity)))
    if (P.isNull(app)) {
      return yield* GitHubAppError.of(GitHubAppErrorKind.Enum.Identity, { reason: "GET /app returned no app" })
    }
    const wire = yield* GitHubAppIdentityResponse.decodeUnknownEffect(app).pipe(
      Effect.mapError(decodeFailure(GitHubAppErrorKind.Enum.Identity))
    )
    const slug = P.isString(wire.slug) ? wire.slug : ""
    const userClient = yield* asBearer(request.installationToken, options)
    const user = yield* userClient.request("GET /users/{username}", { username: `${slug}[bot]` }).pipe(Effect.option)
    const bot = yield* botIdOf(user)
    return yield* AppIdentity.decodeEffect({ slug, name: wire.name, ...O.getSomesStruct({ userId: bot }) }).pipe(
      Effect.mapError(decodeFailure(GitHubAppErrorKind.Enum.Identity))
    )
  })
)

const makeApp: {
  (observe: Observer): (options: GitHubAppOptions.Encoded) => Effect.Effect<GitHubAppShape>
  (options: GitHubAppOptions.Encoded, observe: Observer): Effect.Effect<GitHubAppShape>
} = dual(2, (options: GitHubAppOptions.Encoded, observe: Observer): Effect.Effect<GitHubAppShape> =>
  Effect.sync(() => {
    const identity: GitHubAppShape["identity"] = (request) => resolveIdentity(request, options)
    const installations: GitHubAppShape["installations"] = (credentials) => listInstallations(credentials, options)
    const revoke: GitHubAppShape["revoke"] = (token) => revokeToken(token, options)
    const token: GitHubAppShape["token"] = (request) => mintToken(request, { options, observe })
    const scopedToken: GitHubAppShape["scopedToken"] = (request) =>
      Effect.acquireRelease(token(request), (minted) =>
        revoke(minted.token).pipe(
          Effect.ignore({
            log: "Debug",
            message: "revoking a scoped installation token failed; it expires within the hour"
          })
        )
      )
    return { identity, installations, revoke, scopedToken, token }
  })
)

/**
 * GitHub App authentication: mint, revoke and identify.
 *
 * **Details**
 *
 * **This is the only module in the package that imports a JWT signer**, which is what makes the tree-shaking
 * invariant structural rather than aspirational: a consumer that authenticates with a token it already holds imports
 * `GitHubClient` and never reaches this module or its dependency.
 *
 * That constraint is also why the App-authenticated **client** layer lives here as {@link GitHubApp.clientLayer}
 * rather than as a third static on `GitHubClient`: statics on one class share one module, and putting it there would
 * make every token-only consumer link the signer.
 *
 * The JWT signer is `universal-github-app-jwt`: zero dependencies, and `@octokit/auth-app`'s own JWT dependency.
 *
 * **Example** (Count repositories accessible to an app installation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as Redacted from "effect/Redacted"
 *
 * import { GitHubApp } from "@beep/github/GitHubApp"
 * import { GitHubClient } from "@beep/github/GitHubClient"
 *
 * const program = Effect.gen(function* () {
 *   const client = yield* GitHubClient
 *   const accessible = yield* client.request("GET /installation/repositories", { per_page: 1 })
 *   return accessible.total_count
 * })
 *
 * // The app's PEM private key; load the real value from your secret store.
 * const appPrivateKeyPem = "<PEM private key from your secret store>"
 *
 * // Mints an installation token on build, re-mints before expiry, revokes on release.
 * const layer = GitHubApp.clientLayer(
 *   { appId: "12345", privateKey: Redacted.make(appPrivateKeyPem), owner: "my-org" },
 *   {}
 * )
 *
 * const task = Effect.gen(function* () {
 *   const services = yield* Layer.build(layer)
 *   return yield* program.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 * Effect.isEffect(task) // => true
 * ```
 *
 * @category services
 */
export class GitHubApp extends Context.Service<GitHubApp, GitHubAppShape>()($I.id("GitHubApp")) {
  /**
   * The default transport. Bind it once; layers are memoized by reference.
   *
   * **Example** (Reuse the default app transport)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubApp } from "@beep/github/GitHubApp"
   *
   * Layer.isLayer(GitHubApp.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubApp> = Layer.effect(GitHubApp, makeApp({}, observeNothing))

  /**
   * A transport with custom settings.
   *
   * **Gotchas**
   *
   * Parameterized, so **bind the result to a `const`** and reuse it. Calling this at two provide sites builds two
   * instances, because layers are memoized by reference.
   *
   * **Example** (Bind a custom app transport)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubApp } from "@beep/github/GitHubApp"
   *
   * Layer.isLayer(GitHubApp.layerWith({ retry: "Off" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerWith = (options: GitHubAppOptions.Encoded): Layer.Layer<GitHubApp> =>
    Layer.effect(GitHubApp, makeApp(options, observeNothing))

  /**
   * A {@link GitHubClient} authenticated as an app installation.
   *
   * **Details**
   *
   * The token's lifetime is the layer's scope: it is minted on build and **revoked on release**, best-effort, so a
   * workflow does not leave live credentials behind. It is also **re-minted automatically** before it expires
   * (`options.refreshSkew` ahead, one minute by default), so a long-running program does not start answering 401 when
   * the hour ends. Refreshes are serialized behind one permit: concurrent requests that find the token spent mint one
   * replacement and share it. Each refresh revokes the token it replaces, so at most one live token exists at a time.
   *
   * The request's `permissions`, `repositories` and `repositoryIds` narrow every token the layer mints, the first and
   * each refresh alike. The layer does not check what GitHub granted back; a program that must fail closed mints once
   * through `GitHubApp.token` and {@link assertPermissions} before building the layer.
   *
   * Building the layer mints the first token, so a misconfigured app fails construction with `GitHubAppError`. After
   * that, a failure to obtain credentials surfaces to the caller as a `GitHubError { kind: "Unauthorized" }` carrying
   * the `GitHubAppError` as its cause: from a request's point of view, "could not authenticate" is an authorization
   * failure, and widening every method's error channel to say so would tax every caller for a case only this layer
   * can produce.
   *
   * @category layers
   */
  static readonly clientLayer: {
    /**
     * Data-last: the transport settings first, then the token request.
     *
     * **Example** (Construct an installation client layer from settings given first)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     * import * as Redacted from "effect/Redacted"
     *
     * import { GitHubApp } from "@beep/github/GitHubApp"
     *
     * const layer = GitHubApp.clientLayer({ retry: "Off" })({
     *   appId: "12345",
     *   privateKey: Redacted.make("example PEM"),
     *   installationId: 42
     * })
     * Layer.isLayer(layer) // => true
     * ```
     */
    (options: GitHubAppOptions.Encoded): (request: TokenRequest.Encoded) => Layer.Layer<GitHubClient, GitHubAppError>
    /**
     * Data-first: the token request and the transport settings in one call.
     *
     * **Example** (Construct an installation client layer)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     * import * as Redacted from "effect/Redacted"
     *
     * import { GitHubApp } from "@beep/github/GitHubApp"
     *
     * const layer = GitHubApp.clientLayer(
     *   { appId: "12345", privateKey: Redacted.make("example PEM"), installationId: 42 },
     *   {}
     * )
     * Layer.isLayer(layer) // => true
     * ```
     */
    (request: TokenRequest.Encoded, options: GitHubAppOptions.Encoded): Layer.Layer<GitHubClient, GitHubAppError>
  } = dual(
    2,
    (request: TokenRequest.Encoded, options: GitHubAppOptions.Encoded): Layer.Layer<GitHubClient, GitHubAppError> =>
      Layer.effect(GitHubClient, makeRotatingClient(request, options))
  )

  /**
   * An in-memory double: an unstubbed member dies naming itself when it runs.
   *
   * **Example** (Stub installation discovery)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { GitHubApp } from "@beep/github/GitHubApp"
   *
   * const app = GitHubApp.makeTest({ installations: () => Effect.succeed([]) })
   * const program = app.installations({ appId: "12345", privateKey: Redacted.make("test-key") })
   * Effect.runSync(program).length // => 0
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubAppShape>): GitHubAppShape => {
    const given: Partial<GitHubAppShape> = P.isUndefined(overrides) ? {} : overrides
    const identity: GitHubAppShape["identity"] = P.isUndefined(given.identity)
      ? () => Effect.die(unstubbed("identity"))
      : given.identity
    const installations: GitHubAppShape["installations"] = P.isUndefined(given.installations)
      ? () => Effect.die(unstubbed("installations"))
      : given.installations
    const revoke: GitHubAppShape["revoke"] = P.isUndefined(given.revoke)
      ? () => Effect.die(unstubbed("revoke"))
      : given.revoke
    const scopedToken: GitHubAppShape["scopedToken"] = P.isUndefined(given.scopedToken)
      ? () => Effect.die(unstubbed("scopedToken"))
      : given.scopedToken
    const token: GitHubAppShape["token"] = P.isUndefined(given.token)
      ? () => Effect.die(unstubbed("token"))
      : given.token
    return { identity, installations, revoke, scopedToken, token }
  }

  /**
   * {@link GitHubApp.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an app test double)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubApp } from "@beep/github/GitHubApp"
   *
   * Layer.isLayer(GitHubApp.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubAppShape>): Layer.Layer<GitHubApp> =>
    Layer.sync(GitHubApp, () => {
      const shape = GitHubApp.makeTest(overrides)
      const identity: GitHubAppShape["identity"] = shape.identity
      const installations: GitHubAppShape["installations"] = shape.installations
      const revoke: GitHubAppShape["revoke"] = shape.revoke
      const scopedToken: GitHubAppShape["scopedToken"] = shape.scopedToken
      const token: GitHubAppShape["token"] = shape.token
      return GitHubApp.of({ identity, installations, revoke, scopedToken, token })
    })
}

/**
 * The token a rotating client holds now, and the client built over it.
 */
interface HeldClient {
  readonly token: InstallationToken
  readonly client: GitHubClientShape
}

/**
 * A running rotation: an effect that answers a client over a live token, and what it holds now.
 */
interface Rotation {
  readonly fresh: Effect.Effect<GitHubClientShape, GitHubAppError>
  readonly held: Ref.Ref<O.Option<HeldClient>>
}

/**
 * The settings a rotation mints with, and how early it re-mints.
 */
interface RotationSettings {
  readonly options: GitHubAppOptions.Encoded
  readonly skew: Duration.Duration
}

// Closing never waits for the rotation permit: the finalizer marks the client closed, interrupts the in-flight
// refresh child, then revokes the credential it last recorded. A finalizer that queued for the permit would wait
// behind a hung mint.
const startRotation: {
  (settings: RotationSettings): (request: TokenRequest.Encoded) => Effect.Effect<Rotation, never, Scope.Scope>
  (request: TokenRequest.Encoded, settings: RotationSettings): Effect.Effect<Rotation, never, Scope.Scope>
} = dual(
  2,
  Effect.fn("GitHubApp.startRotation")(function* (
    request: TokenRequest.Encoded,
    settings: RotationSettings
  ): Effect.fn.Return<Rotation, never, Scope.Scope> {
    const held = yield* Ref.make(O.none<HeldClient>())
    const owned = yield* Ref.make(O.none<Redacted.Redacted<string>>())
    const app = yield* makeApp(settings.options, (credential) => Ref.set(owned, O.some(credential)))
    const inFlight = yield* Ref.make(O.none<Fiber.Fiber<GitHubClientShape, GitHubAppError>>())
    const closed = yield* Ref.make(false)
    const rotation = yield* Semaphore.make(1)

    const revokeHeld = owned.pipe(
      Ref.get,
      Effect.flatMap((current) =>
        O.match(current, {
          onNone: () => Effect.void,
          onSome: (credential) =>
            app.revoke(credential).pipe(
              Effect.ignore({
                log: "Debug",
                message: "revoking a replaced installation token failed; it expires within the hour"
              })
            )
        })
      )
    )

    const rotate = Effect.uninterruptibleMask(
      Effect.fnUntraced(function* (restore: Restore): Effect.fn.Return<GitHubClientShape, GitHubAppError> {
        yield* restore(revokeHeld)
        yield* Ref.set(owned, O.none())
        const minted = yield* restore(app.token(request))
        const client = yield* restore(makeClientShape({ ...settings.options, token: minted.token }))
        yield* Ref.set(held, O.some({ token: minted, client }))
        return client
      })
    )

    const refresh = Effect.gen(function* () {
      const nowMillis = yield* Clock.currentTimeMillis
      const state = yield* Ref.get(held)
      const live = O.filter(state, (current) => !current.token.isExpired({ nowMillis, skew: settings.skew }))
      return yield* O.match(live, { onNone: () => rotate, onSome: (current) => Effect.succeed(current.client) })
    })

    const fresh = Effect.uninterruptibleMask(
      Effect.fnUntraced(function* (restore: Restore): Effect.fn.Return<GitHubClientShape, GitHubAppError> {
        const isClosed = yield* Ref.get(closed)
        if (isClosed) {
          return yield* Effect.interrupt
        }
        const fiber = yield* Effect.forkChild(refresh, { uninterruptible: false })
        yield* Ref.set(inFlight, O.some(fiber))
        return yield* restore(Fiber.join(fiber)).pipe(
          Effect.ensuring(Fiber.interrupt(fiber)),
          Effect.ensuring(Ref.set(inFlight, O.none()))
        )
      })
    ).pipe(rotation.withPermits(1))

    yield* Effect.addFinalizer(
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* Ref.set(closed, true)
        const active = yield* Ref.get(inFlight)
        if (O.isSome(active)) {
          yield* Fiber.interrupt(active.value)
        }
        yield* revokeHeld
        yield* Ref.set(owned, O.none())
      })
    )

    return { fresh, held }
  })
)

const asUnauthorized = (failure: GitHubAppError): GitHubError =>
  GitHubError.make({
    kind: GitHubErrorKind.Enum.Unauthorized,
    operation: "GitHubApp.clientLayer",
    reason: failure.reason,
    cause: failure
  })

const asGraphQLUnauthorized = (failure: GitHubAppError): GitHubGraphQlError =>
  GitHubGraphQlError.make({
    kind: GitHubErrorKind.Enum.Unauthorized,
    operation: "GitHubApp.clientLayer",
    reason: failure.reason,
    errors: [],
    cause: failure
  })

const forwardingClient = (rotation: Rotation): GitHubClientShape => {
  const current = rotation.fresh.pipe(Effect.mapError(asUnauthorized))
  const currentForGraphQL = rotation.fresh.pipe(Effect.mapError(asGraphQLUnauthorized))

  const request: GitHubClientShape["request"] = dual(
    2,
    <R extends Rest.Route>(route: R, params: Rest.Params<R>): Effect.Effect<Rest.Data<R>, GitHubError> =>
      Effect.flatMap(current, (client) => client.request(route, params))
  )
  const requestDecoded: GitHubClientShape["requestDecoded"] = dual(
    3,
    <A, I>(
      route: string,
      params: Record<string, unknown> & Rest.RequestExtras.Encoded,
      schema: S.Codec<A, I>
    ): Effect.Effect<A, GitHubError> =>
      Effect.flatMap(current, (client) => client.requestDecoded(route, params, schema))
  )
  const paginate: GitHubClientShape["paginate"] = dual(
    3,
    <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      pages: PageOptions
    ): Effect.Effect<ReadonlyArray<Rest.Item<R>>, GitHubError> =>
      Effect.flatMap(current, (client) => client.paginate(route, params, pages))
  )
  const paginateStream: GitHubClientShape["paginateStream"] = dual(
    3,
    <R extends Rest.PaginatingRoute>(
      route: R,
      params: Rest.Params<R>,
      pages: PageOptions
    ): Stream.Stream<Rest.Item<R>, GitHubError> =>
      current.pipe(
        Effect.map((client) => client.paginateStream(route, params, pages)),
        Stream.unwrap
      )
  )
  const graphql: GitHubClientShape["graphql"] = dual(
    2,
    <A, V extends Record<string, unknown>>(
      document: GraphQLDocument<A, V>,
      variables: V
    ): Effect.Effect<A, GitHubGraphQlError> =>
      Effect.flatMap(currentForGraphQL, (client) => client.graphql(document, variables))
  )
  const rateLimit: GitHubClientShape["rateLimit"] = rotation.held.pipe(
    Ref.get,
    Effect.flatMap((state) =>
      O.match(state, { onNone: () => Effect.succeedNone, onSome: (current) => current.client.rateLimit })
    )
  )
  return { graphql, paginate, paginateStream, rateLimit, request, requestDecoded }
}

const makeRotatingClient: {
  (
    options: GitHubAppOptions.Encoded
  ): (request: TokenRequest.Encoded) => Effect.Effect<GitHubClientShape, GitHubAppError, Scope.Scope>
  (
    request: TokenRequest.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.Effect<GitHubClientShape, GitHubAppError, Scope.Scope>
} = dual(
  2,
  Effect.fn("GitHubApp.makeRotatingClient")(function* (
    request: TokenRequest.Encoded,
    options: GitHubAppOptions.Encoded
  ): Effect.fn.Return<GitHubClientShape, GitHubAppError, Scope.Scope> {
    const skew = P.isUndefined(options.refreshSkew) ? DEFAULT_SKEW : options.refreshSkew
    if (!refreshSkewWithinCeiling(skew)) {
      return yield* GitHubAppError.of(GitHubAppErrorKind.Enum.Request, {
        reason: `refreshSkew must be at least zero and under thirty minutes, got ${Duration.format(skew)}`
      })
    }
    const rotation = yield* startRotation(request, { options, skew })
    yield* rotation.fresh
    return forwardingClient(rotation)
  })
)
