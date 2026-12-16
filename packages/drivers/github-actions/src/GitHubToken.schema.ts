/**
 * GitHub App installation tokens minted for a job, persisted across phases and revoked at the end.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { BotIdentity, GitHubAppError, GitHubAppShape } from "@beep/github/GitHubApp"
import { GitHubApp, InstallationToken } from "@beep/github/GitHubApp"
import { GitHubClient } from "@beep/github/GitHubClient"
import { RetryPolicySchema } from "@beep/github/Resilience"
import { RequestSettings } from "@beep/github/Rest"
import type { TokenPermissionError } from "@beep/github/TokenPermissions"
import { PermissionLevel, TokenPermissions } from "@beep/github/TokenPermissions"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { ActionOutputs } from "./ActionOutputs.service.ts"
import type { ActionStateError } from "./ActionState.service.ts"
import { ActionState } from "./ActionState.service.ts"
import { Secret } from "./Secret.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a persisted installation token cannot be used.
 *
 * **Details**
 *
 * One reason, deliberately: everything else that can go wrong here already has an owner. Persistence is an
 * `ActionStateError`, minting is a `GitHubAppError`, and scope verification is a `TokenPermissionError`.
 *
 * **Example** (Recognise an expiry)
 *
 * ```ts
 * import { GitHubTokenErrorReason } from "@beep/github-actions/GitHubToken"
 *
 * GitHubTokenErrorReason.is.Expired("Expired") // => true
 * ```
 *
 * @see {@link GitHubTokenErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GitHubTokenErrorReason = LiteralKit(["Expired"]).pipe(
  $I.annotate("GitHubTokenErrorReason", { description: "Why a persisted installation token cannot be used." })
)

export type GitHubTokenErrorReason = typeof GitHubTokenErrorReason.Type

export declare namespace GitHubTokenErrorReason {
  /**
   * {@link GitHubTokenErrorReason} as it is encoded.
   *
   * @see {@link GitHubTokenErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Expired"
}

/**
 * Raised when the token an earlier phase persisted cannot be used.
 *
 * **Example** (Identify an expired persisted token)
 *
 * ```ts
 * import { GitHubTokenError } from "@beep/github-actions/GitHubToken"
 *
 * GitHubTokenError.make({ reason: "Expired", expiresAt: "2026-10-09T12:00:00Z" }).reason // => "Expired"
 * ```
 *
 * @see {@link GitHubTokenError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GitHubTokenError extends S.TaggedError<GitHubTokenError, { readonly brand: unique symbol }>(
  $I.id("GitHubTokenError")
)(
  "GitHubTokenError",
  {
    /** Why the token cannot be used. */
    reason: GitHubTokenErrorReason.pipe(S.annotateKey({ description: "Why the token cannot be used." })),
    /** When GitHub stopped accepting it, ISO-8601. */
    expiresAt: S.String.pipe(S.annotateKey({ description: "When GitHub stopped accepting it, ISO-8601." }))
  },
  { description: "Raised when the token an earlier phase persisted cannot be used." }
) {
  static readonly is = S.is(this)

  /**
   * Explains when the persisted token expired and why a long-running phase must provision its own.
   *
   * **Example** (Inspect expiry guidance)
   *
   * ```ts
   * import * as Str from "effect/String"
   *
   * import { GitHubTokenError } from "@beep/github-actions/GitHubToken"
   *
   * const error = GitHubTokenError.make({ reason: "Expired", expiresAt: "2026-10-09T12:00:00Z" })
   * Str.includes("2026-10-09T12:00:00Z")(error.message) // => true
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `The installation token persisted by an earlier phase expired at ${this.expiresAt}. An installation token lives about an hour and no later phase can re-mint one, so a long-running phase must provision its own.`
  }
}

export declare namespace GitHubTokenError {
  /**
   * {@link GitHubTokenError} as it is encoded.
   *
   * @see {@link GitHubTokenError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitHubTokenError"
    readonly reason: GitHubTokenErrorReason.Encoded
    readonly expiresAt: string
  }
}

const DEFAULT_KEY = "githubToken"

const stateKeyOf = (options: { readonly stateKey?: string }): string =>
  P.isUndefined(options.stateKey) ? DEFAULT_KEY : options.stateKey

/**
 * Options for minting and persisting an installation token.
 *
 * **Details**
 *
 * `required` is verified against what GitHub actually granted, which can be narrower than what was asked for. It is
 * checked before the token is persisted, so a workflow with a misconfigured installation fails at `pre` with a message
 * naming the missing permission rather than in the middle of `main` with a `403` on one request. `stateKey` has one
 * default, `githubToken`, so `pre` and `post` agree without saying so.
 *
 * **Example** (Validate provision options)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import * as S from "effect/Schema"
 *
 * import { ProvisionOptions } from "@beep/github-actions/GitHubToken"
 *
 * S.is(ProvisionOptions)({ appId: "123", privateKey: Redacted.make("example PEM") }) // => true
 * ```
 *
 * @see {@link ProvisionOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProvisionOptions extends S.Opaque<ProvisionOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The app id or client id. */
    appId: S.String.pipe(S.annotateKey({ description: "The app id or client id." })),
    /** The app's private key, in PEM. */
    privateKey: S.Redacted(S.String).pipe(S.annotateKey({ description: "The app's private key, in PEM." })),
    /** The installation. Discovered from `owner`, or from the app's only installation, when omitted. */
    installationId: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The installation id, discovered when omitted." })
    ),
    /** The account whose installation to use, when `installationId` is omitted. */
    owner: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The account whose installation to discover." })),
    /** The permissions the action needs, verified against what GitHub granted. */
    required: S.optionalKey(S.Record(S.String, PermissionLevel)).pipe(
      S.annotateKey({ description: "The permissions to verify before persisting the token." })
    ),
    /** The `GITHUB_STATE` key. */
    stateKey: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The state key; githubToken when omitted." }))
  }).pipe($I.annotate("ProvisionOptions", { description: "Options for minting and persisting an installation token." }))
) {}

export declare namespace ProvisionOptions {
  /**
   * {@link ProvisionOptions} as it is encoded: the plain object `GitHubToken.provision` takes.
   *
   * @see {@link ProvisionOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly appId: string
    readonly privateKey: Redacted.Redacted<string>
    readonly installationId?: number
    readonly owner?: string
    readonly required?: { readonly [name: string]: PermissionLevel.Encoded }
    readonly stateKey?: string
  }
}

/**
 * Options for reading a persisted installation token.
 *
 * **Details**
 *
 * `skew` is how long before the stated expiry the token counts as spent, a minute when omitted. The window exists
 * because the check and the request it guards are not the same instant.
 *
 * **Example** (Validate read options)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ReadOptions } from "@beep/github-actions/GitHubToken"
 *
 * S.is(ReadOptions)({ stateKey: "releaseToken" }) // => true
 * ```
 *
 * @see {@link ReadOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ReadOptions extends S.Opaque<ReadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The `GITHUB_STATE` key. */
    stateKey: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The state key; githubToken when omitted." })),
    /** How long before the stated expiry to treat the token as spent. */
    skew: S.optionalKey(S.Duration).pipe(
      S.annotateKey({ description: "The expiry safety window; one minute when omitted." })
    )
  }).pipe($I.annotate("ReadOptions", { description: "Options for reading a persisted installation token." }))
) {}

export declare namespace ReadOptions {
  /**
   * {@link ReadOptions} as it is encoded: the plain object the readers take.
   *
   * @see {@link ReadOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly stateKey?: string
    readonly skew?: Duration.Duration
  }
}

/**
 * How to build a client from a persisted token.
 *
 * **Details**
 *
 * The read options, the request settings every GitHub client shares (`baseUrl`, `fetch`, `userAgent`, `budgetLabel`)
 * and `retry`: the client's own policy when omitted, `"Off"` to disable it.
 *
 * **Example** (Validate client options)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ClientLayerOptions } from "@beep/github-actions/GitHubToken"
 *
 * S.is(ClientLayerOptions)({ baseUrl: "https://ghe.example.com/api/v3", retry: "Off" }) // => true
 * ```
 *
 * @see {@link ClientLayerOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ClientLayerOptions extends S.Opaque<ClientLayerOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ReadOptions.fields,
    ...RequestSettings.fields,
    /** Retry behavior. Defaults to the client's own policy; `"Off"` disables it. */
    retry: S.optionalKey(S.Union([RetryPolicySchema, S.Literal("Off")])).pipe(
      S.annotateKey({ description: 'Retry behavior. Defaults to the client\'s own policy; "Off" disables it.' })
    )
  }).pipe($I.annotate("ClientLayerOptions", { description: "How to build a client from a persisted token." }))
) {}

export declare namespace ClientLayerOptions {
  /**
   * {@link ClientLayerOptions} as it is encoded: the plain object `GitHubToken.clientLayer` takes.
   *
   * @see {@link ClientLayerOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends ReadOptions.Encoded, RequestSettings.Encoded {
    readonly retry?: RetryPolicySchema.Encoded | "Off"
  }
}

interface Minted {
  readonly app: GitHubAppShape
  readonly options: ProvisionOptions.Encoded
  readonly minted: InstallationToken
}

/**
 * Resolve the app's identity onto a minted token, degrading rather than failing.
 *
 * The identity is what makes a commit say `my-app[bot]` instead of `github-actions[bot]`. It is worth a request and it
 * is not worth an action: a `GET /app` hiccup must not fail a release, so the failure is logged and the token comes
 * back without the identity fields, and `botIdentity()` falls back on its own. The installation token is supplied to
 * the lookup on purpose: `GET /users/{slug}[bot]` rejects an app JWT, so without one the request runs unauthenticated
 * against GitHub's sixty-per-hour-per-IP limit.
 */
const identified = Effect.fn("identified")(function* (input: Minted): Effect.fn.Return<InstallationToken> {
  const resolved = yield* Effect.result(
    input.app.identity({
      appId: input.options.appId,
      privateKey: input.options.privateKey,
      installationToken: input.minted.token
    })
  )
  if (Result.isFailure(resolved)) {
    yield* Effect.logWarning(
      `Could not resolve the app's identity; commits will be attributed to github-actions[bot]: ${resolved.failure.message}`
    )
    return input.minted
  }
  const identity = resolved.success
  return InstallationToken.make({
    token: input.minted.token,
    expiresAt: input.minted.expiresAt,
    installationId: input.minted.installationId,
    permissions: input.minted.permissions,
    appSlug: identity.slug,
    appName: identity.name,
    ...O.getSomesStruct({ appUserId: O.fromUndefinedOr(identity.userId) })
  })
})

/**
 * The GitHub App token lifecycle, shaped like a workflow: mint in `pre`, use in `main`, revoke in `post`.
 *
 * **Details**
 *
 * The three phases are three separate processes, so nothing survives between them except what `GITHUB_STATE`
 * carries, which is why this is a persistence problem rather than a `Scope`. That is also why
 * `GitHubApp.scopedToken` is the wrong primitive here and `GitHubApp.clientLayer` a different thing entirely: both
 * revoke when their scope closes, and the scope closes at the end of `pre`, before `main` has run a single request.
 *
 * The token lives about an hour, and no later phase can re-mint one. The credentials that could are the app's private
 * key, and persisting that through `GITHUB_STATE` (a plaintext file by GitHub's protocol) would trade a one-hour token
 * for a permanent one. So the contract is stated rather than worked around: {@link GitHubToken.read} fails typed when
 * the persisted token is spent, and a phase that can outlive the hour calls {@link GitHubToken.provision} itself.
 *
 * Every member's `R` says which services it needs, and this table says which parts of each it touches, so a partial
 * double is built from the documentation rather than from a stack trace:
 *
 * | Member | `ActionState` | `ActionOutputs` | `GitHubApp` |
 * | --- | --- | --- | --- |
 * | `provision` | `save` | `setSecret` | `token`, `identity`, `revoke` |
 * | `read` | `get` | none | none |
 * | `botIdentity` | `get` | none | none |
 * | `clientLayer` | `get` | none | none |
 * | `dispose` | `getOptional` | none | `revoke` |
 *
 * **Example** (Provision a GitHub App token with write permissions)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Redacted from "effect/Redacted"
 *
 * import { GitHubToken } from "@beep/github-actions/GitHubToken"
 *
 * const pre = GitHubToken.provision({
 *   appId: "123456",
 *   privateKey: Redacted.make("example PEM private key"),
 *   owner: "acme",
 *   required: { contents: "write", pull_requests: "write" }
 * })
 * Effect.isEffect(pre) // => true
 * ```
 *
 * @category programs
 */
export abstract class GitHubToken {
  /**
   * Mint a token, verify its scopes, mask it and persist it for later phases.
   *
   * **Details**
   *
   * An `acquireUseRelease`, and the release arm is the load-bearing part: if scope verification or persistence fails,
   * the minted token is revoked rather than left live until GitHub expires it. A workflow that retries a failing `pre`
   * would otherwise leave an hour's worth of unreferenced write tokens behind, each a credential nobody is tracking.
   *
   * The masking happens before the persistence, through {@link Secret.forRunnerFile}, so the ordering is structural
   * rather than remembered: `GITHUB_STATE` is plaintext by protocol, and the runner's log filter is the only defense.
   *
   * **Gotchas**
   *
   * A provision that fails after minting revokes the token best-effort, and a failed revocation never replaces the
   * original failure.
   *
   * **Example** (Construct token provisioning for the pre phase)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { GitHubToken } from "@beep/github-actions/GitHubToken"
   *
   * const program = GitHubToken.provision({
   *   appId: "123456",
   *   privateKey: Redacted.make("example PEM private key"),
   *   owner: "acme",
   *   required: { contents: "write" }
   * })
   * Effect.isEffect(program) // => true
   * ```
   *
   * @category programs
   */
  static readonly provision = Effect.fn("GitHubToken.provision")(function* (
    options: ProvisionOptions.Encoded
  ): Effect.fn.Return<
    InstallationToken,
    GitHubAppError | TokenPermissionError | ActionStateError,
    GitHubApp | ActionState | ActionOutputs
  > {
    const app = yield* GitHubApp
    const state = yield* ActionState
    const key = stateKeyOf(options)
    return yield* Effect.acquireUseRelease(
      app.token({
        appId: options.appId,
        privateKey: options.privateKey,
        ...O.getSomesStruct({
          installationId: O.fromUndefinedOr(options.installationId),
          owner: O.fromUndefinedOr(options.owner)
        })
      }),
      Effect.fnUntraced(function* (
        minted: InstallationToken
      ): Effect.fn.Return<InstallationToken, TokenPermissionError | ActionStateError, ActionOutputs> {
        if (P.isNotUndefined(options.required)) {
          yield* TokenPermissions.fromGitHub(minted.permissions).assertSufficient(options.required)
        }
        yield* Secret.forRunnerFile(minted.token)
        const enriched = yield* identified({ app, options, minted })
        yield* state.save(key, enriched, InstallationToken)
        return enriched
      }),
      (minted, exit) =>
        Exit.match(exit, {
          onSuccess: () => Effect.void,
          onFailure: () =>
            Effect.ignore(app.revoke(minted.token), {
              log: "Warn",
              message:
                "Could not revoke the installation token minted by a failed provision; it stays live until it expires"
            })
        })
    )
  })

  /**
   * The token an earlier phase persisted.
   *
   * **Gotchas**
   *
   * Fails with {@link GitHubTokenError} when it is spent, and with `ActionStateError` when no token was persisted.
   * Without that check a `main` phase that outlived the hour would simply start answering `401` with no explanation,
   * the hardest failure in this lifecycle to diagnose from a workflow log.
   *
   * **Example** (Construct a persisted token read)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubToken } from "@beep/github-actions/GitHubToken"
   *
   * Effect.isEffect(GitHubToken.read({ stateKey: "githubToken" })) // => true
   * ```
   *
   * @category programs
   */
  static readonly read = Effect.fn("GitHubToken.read")(function* (
    options: ReadOptions.Encoded
  ): Effect.fn.Return<InstallationToken, ActionStateError | GitHubTokenError, ActionState> {
    const state = yield* ActionState
    const token = yield* state.get(stateKeyOf(options), InstallationToken)
    const now = yield* DateTime.now
    const expired = token.isExpired({
      nowMillis: DateTime.toEpochMillis(now),
      ...O.getSomesStruct({ skew: O.fromUndefinedOr(options.skew) })
    })
    if (expired) {
      return yield* GitHubTokenError.make({
        reason: GitHubTokenErrorReason.Enum.Expired,
        expiresAt: DateTime.formatIso(token.expiresAt)
      })
    }
    return token
  })

  /**
   * The committer identity a commit made with the persisted token should carry.
   *
   * **Details**
   *
   * Pure once the token is in hand (the identity fields travel with it), so this costs one state read and no request.
   *
   * **Example** (Construct a committer identity lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubToken } from "@beep/github-actions/GitHubToken"
   *
   * Effect.isEffect(GitHubToken.botIdentity({})) // => true
   * ```
   *
   * @category programs
   */
  static readonly botIdentity = Effect.fn("GitHubToken.botIdentity")(function* (
    options: ReadOptions.Encoded
  ): Effect.fn.Return<BotIdentity, ActionStateError | GitHubTokenError, ActionState> {
    const token = yield* GitHubToken.read(options)
    return token.botIdentity()
  })

  /**
   * A client built from the persisted token.
   *
   * **Details**
   *
   * Built with `GitHubClient.layerFromToken` rather than through `GitHubApp`, and the difference matters: the App path
   * links a JWT signer and needs the private key, neither of which a later phase has or should have. This path needs
   * only the token the `pre` phase already minted.
   *
   * A parameterized layer factory mints a fresh layer per call and layers memoize by reference, so bind it to a
   * `const` rather than calling it at each composition site.
   *
   * **Example** (Bind a client layer for later composition)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubToken } from "@beep/github-actions/GitHubToken"
   *
   * Layer.isLayer(GitHubToken.clientLayer({ retry: "Off" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly clientLayer = (
    options: ClientLayerOptions.Encoded
  ): Layer.Layer<GitHubClient, ActionStateError | GitHubTokenError, ActionState> =>
    GitHubToken.read(options).pipe(
      Effect.map((token) =>
        GitHubClient.layerFromToken({
          token: token.token,
          ...O.getSomesStruct({
            retry: O.fromUndefinedOr(options.retry),
            baseUrl: O.fromUndefinedOr(options.baseUrl),
            userAgent: O.fromUndefinedOr(options.userAgent),
            fetch: O.fromUndefinedOr(options.fetch),
            budgetLabel: O.fromUndefinedOr(options.budgetLabel)
          })
        })
      ),
      Layer.unwrap
    )

  /**
   * Revoke the persisted token, if there is one.
   *
   * **Details**
   *
   * `getOptional`, so a `post` phase that runs after a `pre` that never got as far as provisioning is a no-op rather
   * than a failure: the common shape of a workflow that failed early, and the last thing it needs is a second failure
   * on the way out.
   *
   * An already-expired token is not revoked either: GitHub has already stopped accepting it, so the request would fail
   * and the only thing it could accomplish is turning a successful run into a failed one.
   *
   * **Example** (Construct token cleanup for the post phase)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubToken } from "@beep/github-actions/GitHubToken"
   *
   * Effect.isEffect(GitHubToken.dispose({})) // => true
   * ```
   *
   * @category programs
   */
  static readonly dispose = Effect.fn("GitHubToken.dispose")(function* (
    options: ReadOptions.Encoded
  ): Effect.fn.Return<void, ActionStateError | GitHubAppError, GitHubApp | ActionState> {
    const app = yield* GitHubApp
    const state = yield* ActionState
    const found = yield* state.getOptional(stateKeyOf(options), InstallationToken)
    if (O.isNone(found)) {
      return
    }
    const now = yield* DateTime.now
    if (found.value.isExpired({ nowMillis: DateTime.toEpochMillis(now), skew: Duration.zero })) {
      yield* Effect.logDebug("The installation token had already expired; nothing to revoke.")
      return
    }
    yield* app.revoke(found.value.token)
  })
}
