/**
 * Token permission levels and the comparison between what a token holds and what a caller requires.
 *
 * **Details**
 *
 * GitHub reports an installation token's grants as a map of permission names to `read`, `write` or `admin`.
 * `TokenPermissions` compares that map against a requirement and reports the gaps and the surplus, and its two
 * assertions fail with `TokenPermissionError`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * How much access a permission grants.
 *
 * **Example** (Validate a supported permission level)
 *
 * ```ts
 * import { PermissionLevel } from "@beep/github/TokenPermissions"
 *
 * PermissionLevel.is("write") // => true
 * PermissionLevel.is("superuser") // => false
 * ```
 *
 * @see {@link PermissionLevel.Encoded} for the input alternatives including `"read"` and `"write"`
 * @category models
 */
// literal-case: GitHub's token permission levels, as its REST API reports them
export const PermissionLevel = LiteralKit(["read", "write", "admin"]).pipe(
  $I.annotate("PermissionLevel", { description: "How much access a permission grants." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type PermissionLevel = typeof PermissionLevel.Type

export declare namespace PermissionLevel {
  /**
   * {@link PermissionLevel} as it is encoded.
   *
   * @see {@link PermissionLevel} for the schema that distinguishes the cases including `"read"` and `"write"`
   * @category models
   */
  export type Encoded = "read" | "write" | "admin"
}

const rank = PermissionLevel.match({
  read: () => 1,
  write: () => 2,
  admin: () => 3
})

/**
 * A permission the token does not have enough of.
 *
 * **Example** (Record a permission below the required level)
 *
 * ```ts
 * import { PermissionGap } from "@beep/github/TokenPermissions"
 *
 * PermissionGap.make({ permission: "contents", required: "write", granted: "read" }).required // => "write"
 * ```
 *
 * @see {@link PermissionGap.Encoded} for the `permission`, `required` and `granted` fields
 * @category models
 */
export class PermissionGap extends S.Opaque<PermissionGap, { readonly brand: unique symbol }>()(
  S.Struct({
    permission: S.String.pipe(S.annotateKey({ description: 'The permission\'s name, e.g. `"contents"`.' })),
    required: PermissionLevel.pipe(S.annotateKey({ description: "What was asked for." })),
    granted: S.optionalKey(PermissionLevel).pipe(
      S.annotateKey({ description: "What the token has, when it has any at all." })
    )
  }).pipe($I.annotate("PermissionGap", { description: "A permission the token does not have enough of." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace PermissionGap {
  /**
   * {@link PermissionGap} as it is encoded.
   *
   * @see {@link PermissionGap} for the schema that checks the `permission`, `required` and `granted` fields
   * @category models
   */
  export interface Encoded {
    readonly permission: string
    readonly required: PermissionLevel.Encoded
    readonly granted?: PermissionLevel.Encoded
  }
}

/**
 * A permission the token has and did not need.
 *
 * **Example** (Record an unrequested permission)
 *
 * ```ts
 * import { ExtraPermission } from "@beep/github/TokenPermissions"
 *
 * ExtraPermission.make({ permission: "issues", granted: "write" }).granted // => "write"
 * ```
 *
 * @see {@link ExtraPermission.Encoded} for the `permission`, `granted` and `required` fields
 * @category models
 */
export class ExtraPermission extends S.Opaque<ExtraPermission, { readonly brand: unique symbol }>()(
  S.Struct({
    permission: S.String.pipe(S.annotateKey({ description: 'The permission\'s name, e.g. `"contents"`.' })),
    granted: PermissionLevel.pipe(S.annotateKey({ description: "What the token has." })),
    required: S.optionalKey(PermissionLevel).pipe(
      S.annotateKey({ description: "What was asked for, when anything was." })
    )
  }).pipe($I.annotate("ExtraPermission", { description: "A permission the token has and did not need." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ExtraPermission {
  /**
   * {@link ExtraPermission} as it is encoded.
   *
   * @see {@link ExtraPermission} for the schema that checks the `permission`, `granted` and `required` fields
   * @category models
   */
  export interface Encoded {
    readonly permission: string
    readonly granted: PermissionLevel.Encoded
    readonly required?: PermissionLevel.Encoded
  }
}

/**
 * What comparing a token's permissions against a requirement found.
 *
 * **Example** (Inspect an exact permission match)
 *
 * ```ts
 * import { PermissionResult } from "@beep/github/TokenPermissions"
 *
 * PermissionResult.make({ missing: [], extra: [] }).exact // => true
 * ```
 *
 * @see {@link PermissionResult.Encoded} for the `missing` and `extra` fields
 * @category models
 */
export class PermissionResult extends S.Class<PermissionResult, { readonly brand: unique symbol }>(
  $I.id("PermissionResult")
)(
  {
    missing: S.Array(PermissionGap).pipe(S.annotateKey({ description: "Permissions that are missing or too weak." })),
    extra: S.Array(ExtraPermission).pipe(
      S.annotateKey({ description: "Permissions granted beyond what was asked for." })
    )
  },
  { description: "What comparing a token's permissions against a requirement found." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Nothing missing.
   *
   * **Example** (Check that no permissions are missing)
   *
   * ```ts
   * import { PermissionResult } from "@beep/github/TokenPermissions"
   *
   * PermissionResult.make({ missing: [], extra: [] }).satisfied // => true
   * ```
   *
   * @category predicates
   */
  get satisfied(): boolean {
    return A.isReadonlyArrayEmpty(this.missing)
  }

  /**
   * Nothing missing and nothing spare.
   *
   * **Example** (Detect surplus permissions)
   *
   * ```ts
   * import { ExtraPermission, PermissionResult } from "@beep/github/TokenPermissions"
   *
   * const result = PermissionResult.make({
   *   missing: [],
   *   extra: [ExtraPermission.make({ permission: "issues", granted: "read" })]
   * })
   * result.exact // => false
   * ```
   *
   * @category predicates
   */
  get exact(): boolean {
    return this.satisfied && A.isReadonlyArrayEmpty(this.extra)
  }
}

export declare namespace PermissionResult {
  /**
   * {@link PermissionResult} as it is encoded.
   *
   * @see {@link PermissionResult} for the schema that checks the `missing` and `extra` fields
   * @category models
   */
  export interface Encoded {
    readonly missing: ReadonlyArray<PermissionGap.Encoded>
    readonly extra: ReadonlyArray<ExtraPermission.Encoded>
  }
}

/**
 * Which token-permission assertion failed: a permission missing or too weak, or one granted beyond the requirement.
 *
 * **Example** (Name the failed assertion)
 *
 * ```ts
 * import { TokenPermissionErrorKind } from "@beep/github/TokenPermissions"
 *
 * TokenPermissionErrorKind.is.Excess("Excess") // => true
 * ```
 *
 * @see {@link TokenPermissionErrorKind.Encoded} for the input alternatives `"Insufficient"` and `"Excess"`
 * @category models
 */
export const TokenPermissionErrorKind = LiteralKit(["Insufficient", "Excess"]).pipe(
  $I.annotate("TokenPermissionErrorKind", {
    description:
      "Which token-permission assertion failed: a permission missing or too weak, or one granted beyond the requirement."
  })
)

export type TokenPermissionErrorKind = typeof TokenPermissionErrorKind.Type

export declare namespace TokenPermissionErrorKind {
  /**
   * {@link TokenPermissionErrorKind} as it is encoded.
   *
   * @see {@link TokenPermissionErrorKind} for the schema that distinguishes the cases `"Insufficient"` and `"Excess"`
   * @category models
   */
  export type Encoded = "Insufficient" | "Excess"
}

/**
 * A token asked for access it does not have, or has access it did not ask for.
 *
 * **Example** (Describe a missing permission)
 *
 * ```ts
 * import { PermissionGap, PermissionResult, TokenPermissionError } from "@beep/github/TokenPermissions"
 *
 * const result = PermissionResult.make({
 *   missing: [PermissionGap.make({ permission: "contents", required: "write" })],
 *   extra: []
 * })
 * TokenPermissionError.make({ kind: "Insufficient", result }).message // => "token is missing contents:write"
 * ```
 *
 * @see {@link TokenPermissionError.Encoded} for the `_tag`, `kind` and `result` fields
 * @category errors
 */
export class TokenPermissionError extends S.TaggedError<TokenPermissionError, { readonly brand: unique symbol }>(
  $I.id("TokenPermissionError")
)(
  "TokenPermissionError",
  {
    kind: TokenPermissionErrorKind.pipe(S.annotateKey({ description: "Which assertion failed." })),
    result: PermissionResult.pipe(S.annotateKey({ description: "The comparison that produced it." }))
  },
  { description: "A token asked for access it does not have, or has access it did not ask for." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Describes the missing or unrequested permissions that caused the assertion to fail.
   *
   * **Example** (Describe surplus access)
   *
   * ```ts
   * import { ExtraPermission, PermissionResult, TokenPermissionError } from "@beep/github/TokenPermissions"
   *
   * const result = PermissionResult.make({
   *   missing: [],
   *   extra: [ExtraPermission.make({ permission: "issues", granted: "write" })]
   * })
   * TokenPermissionError.make({ kind: "Excess", result }).message // => "token has unrequested issues:write"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return TokenPermissionErrorKind.match(this.kind, {
      Insufficient: () =>
        `token is missing ${pipe(
          this.result.missing,
          A.map((gap) => `${gap.permission}:${gap.required}`),
          A.join(", ")
        )}`,
      Excess: () =>
        `token has unrequested ${pipe(
          this.result.extra,
          A.map((extra) => `${extra.permission}:${extra.granted}`),
          A.join(", ")
        )}`
    })
  }
}

export declare namespace TokenPermissionError {
  /**
   * {@link TokenPermissionError} as it is encoded.
   *
   * @see {@link TokenPermissionError} for the schema that checks the `_tag`, `kind` and `result` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TokenPermissionError"
    readonly kind: TokenPermissionErrorKind.Encoded
    readonly result: PermissionResult.Encoded
  }
}

const gapsAgainst =
  (granted: R.ReadonlyRecord<string, PermissionLevel>) =>
  ([permission, want]: readonly [string, PermissionLevel]): ReadonlyArray<PermissionGap> =>
    R.get(granted, permission).pipe(
      O.match({
        onNone: () => [PermissionGap.make({ permission, required: want })],
        onSome: (have) =>
          rank(have) < rank(want) ? [PermissionGap.make({ permission, required: want, granted: have })] : []
      })
    )

const extrasAgainst =
  (required: R.ReadonlyRecord<string, PermissionLevel>) =>
  ([permission, have]: readonly [string, PermissionLevel]): ReadonlyArray<ExtraPermission> =>
    R.get(required, permission).pipe(
      O.match({
        onNone: () => [ExtraPermission.make({ permission, granted: have })],
        onSome: (want) =>
          rank(have) > rank(want) ? [ExtraPermission.make({ permission, granted: have, required: want })] : []
      })
    )

/**
 * The permissions a token was granted, and what they satisfy.
 *
 * **Details**
 *
 * A pure class, not a service. It compares permission levels (`read < write < admin`), so there is no layer and no
 * test double: a caller holds the permissions GitHub already gave it (`InstallationToken.permissions`) and compares
 * them. The only `Effect`s are the two assertions, which fail with `TokenPermissionError` because failing typed is
 * more useful than returning a boolean.
 *
 * **Example** (Assert write permissions for contents and pull requests)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { TokenPermissions } from "@beep/github/TokenPermissions"
 *
 * const granted = TokenPermissions.fromGitHub({ contents: "write", pull_requests: "write" })
 * const check = granted
 *   .assertSufficient({ contents: "write", pull_requests: "write" })
 *   .pipe(Effect.as("permissions sufficient"))
 *
 * Effect.runSync(check) // => "permissions sufficient"
 * ```
 *
 * @see {@link TokenPermissions.Encoded} for the `granted` map of permission names to access levels
 * @category models
 */
export class TokenPermissions extends S.Class<TokenPermissions, { readonly brand: unique symbol }>(
  $I.id("TokenPermissions")
)(
  {
    granted: S.Record(S.String, PermissionLevel).pipe(S.annotateKey({ description: "Permission name to level." }))
  },
  { description: "The permissions a token was granted, and what they satisfy." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Read GitHub's permission map, ignoring anything unrecognized.
   *
   * **Details**
   *
   * GitHub adds permission levels over time; a token carrying one this package does not know about is not a reason to
   * fail a comparison about a different permission entirely. Every name is kept as an own key, `__proto__` included.
   *
   * **Example** (Ignore an unknown permission level)
   *
   * ```ts
   * import * as R from "effect/Record"
   *
   * import { TokenPermissions } from "@beep/github/TokenPermissions"
   *
   * R.has(TokenPermissions.fromGitHub({ contents: "write", future: "custom" }).granted, "future") // => false
   * ```
   *
   * @category constructors
   */
  static fromGitHub(permissions: R.ReadonlyRecord<string, string>): TokenPermissions {
    return TokenPermissions.make({ granted: R.filter(permissions, PermissionLevel.is) })
  }

  /**
   * Compare against a requirement. Pure and total.
   *
   * **Example** (Compare read access against a write requirement)
   *
   * ```ts
   * import { TokenPermissions } from "@beep/github/TokenPermissions"
   *
   * TokenPermissions.fromGitHub({ contents: "read" }).compare({ contents: "write" }).satisfied // => false
   * ```
   *
   * @category getters
   */
  compare(required: R.ReadonlyRecord<string, PermissionLevel>): PermissionResult {
    const wanted = R.toEntries(required)
    const held = R.toEntries(this.granted)
    return PermissionResult.make({
      missing: A.flatMap(wanted, gapsAgainst(this.granted)),
      extra: A.flatMap(held, extrasAgainst(required))
    })
  }

  /**
   * Fail unless every required permission is held at least at the level asked for.
   *
   * **Example** (Accept permissions above the required level)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { TokenPermissions } from "@beep/github/TokenPermissions"
   *
   * const check = TokenPermissions.fromGitHub({ contents: "admin" })
   *   .assertSufficient({ contents: "write" })
   *   .pipe(Effect.as("sufficient"))
   * Effect.runSync(check) // => "sufficient"
   * ```
   *
   * @category predicates
   */
  assertSufficient(required: R.ReadonlyRecord<string, PermissionLevel>): Effect.Effect<void, TokenPermissionError> {
    const result = this.compare(required)
    return result.satisfied
      ? Effect.void
      : Effect.fail(TokenPermissionError.make({ kind: TokenPermissionErrorKind.Enum.Insufficient, result }))
  }

  /**
   * Fail unless the token holds exactly what was asked for.
   *
   * **Details**
   *
   * For the workflow that wants a least-privilege token and treats a broader one as a misconfiguration worth stopping
   * for. A token that is both short of the requirement and broader than it fails as `Insufficient`.
   *
   * **Example** (Accept a least-privilege permission match)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { TokenPermissions } from "@beep/github/TokenPermissions"
   *
   * const check = TokenPermissions.fromGitHub({ contents: "write" })
   *   .assertExact({ contents: "write" })
   *   .pipe(Effect.as("exact"))
   * Effect.runSync(check) // => "exact"
   * ```
   *
   * @category predicates
   */
  assertExact(required: R.ReadonlyRecord<string, PermissionLevel>): Effect.Effect<void, TokenPermissionError> {
    const result = this.compare(required)
    if (!result.satisfied) {
      return Effect.fail(TokenPermissionError.make({ kind: TokenPermissionErrorKind.Enum.Insufficient, result }))
    }
    return result.exact
      ? Effect.void
      : Effect.fail(TokenPermissionError.make({ kind: TokenPermissionErrorKind.Enum.Excess, result }))
  }
}

export declare namespace TokenPermissions {
  /**
   * {@link TokenPermissions} as it is encoded.
   *
   * @see {@link TokenPermissions} for the schema that checks the `granted` map of permission names to access levels
   * @category models
   */
  export interface Encoded {
    readonly granted: { readonly [x: string]: PermissionLevel.Encoded }
  }
}
