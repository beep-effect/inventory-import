/**
 * What a valid session cookie says, the one request detail a span carries, and how the signing secret is chosen.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { BetterAuthSettings } from "./BetterAuth.config.ts"
import { BetterAuthConfigError } from "./BetterAuth.errors.ts"
import { $I } from "./internal/identity.ts"
import { minimumSecretLength } from "./internal/signingSecret.ts"

/** The text of an id Better Auth stores: 1 to 64 letters, digits, `_` or `-`. */
const IdText = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/))

/**
 * Better Auth's account id: who signed in
 *
 * **Details**
 *
 * Better Auth's account id: who signed in. A host decodes it into its own id type.
 *
 * @see {@link AuthUserId.Encoded} for the auth user id supplied as a string
 * @category models
 */
export const AuthUserId = IdText.pipe(
  S.brand("AuthUserId"),
  $I.annotate("AuthUserId", { description: "Better Auth's account id: who signed in" })
)

export type AuthUserId = typeof AuthUserId.Type

export declare namespace AuthUserId {
  /**
   * The account identifier as issued by Better Auth.
   *
   * @see {@link AuthUserId} for the schema that checks the auth user id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Better Auth's organization id
 *
 * **Details**
 *
 * Better Auth's organization id: the organization a session last chose.
 *
 * @see {@link AuthOrganizationId.Encoded} for the auth organization id supplied as a string
 * @category models
 */
export const AuthOrganizationId = IdText.pipe(
  S.brand("AuthOrganizationId"),
  $I.annotate("AuthOrganizationId", { description: "Better Auth's organization id" })
)

export type AuthOrganizationId = typeof AuthOrganizationId.Type

export declare namespace AuthOrganizationId {
  /**
   * The organization identifier as issued by Better Auth.
   *
   * @see {@link AuthOrganizationId} for the schema that checks the auth organization id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The email an account signs in with
 *
 * @see {@link AuthEmail.Encoded} for the auth email supplied as a string
 * @category models
 */
export const AuthEmail = Email.pipe(
  $I.annotate("AuthEmail", { description: "The email an account signs in with" }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

export type AuthEmail = typeof AuthEmail.Type

export declare namespace AuthEmail {
  /**
   * The account email before schema decoding.
   *
   * @see {@link AuthEmail} for the schema that checks the auth email supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What a valid session cookie says: whose it is, where they work, and when it ends
 *
 * **Details**
 *
 * What a valid session cookie says: whose it is, which organization they are working in, and when the session ends
 * unless it is renewed first.
 *
 * @see {@link AuthSession.Encoded} for fields such as `userId` and `email`
 * @category models
 */
export class AuthSession extends S.Opaque<AuthSession, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: AuthUserId.pipe(S.annotateKey({ description: "Who signed in" })),
    email: AuthEmail.pipe(S.annotateKey({ description: "The email the person signed in with, for the account menu" })),
    impersonatorName: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "The operator's name while this session is signed in as the person. None: the person signed in"
      }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    activeOrganizationId: AuthOrganizationId.pipe(
      S.annotateKey({ description: "The organization the person last chose. None until they belong to one" }),
      S.OptionFromOptionalNullOr
    ),
    expiresAt: S.DateTimeUtc.pipe(
      S.annotateKey({
        description:
          "When the session ends, as its stored row says now: a read pushed to the page is judged again by then"
      })
    )
  }).pipe(
    $I.annotate("AuthSession", {
      description: "What a valid session cookie says: whose it is, where they work, and when it ends"
    })
  )
) {}

export declare namespace AuthSession {
  /**
   * The account ID and email, the expiry instant and the optional active organization.
   *
   * @see {@link AuthSession} for the schema that checks fields such as `userId` and `email`
   * @category models
   */
  export interface Encoded {
    readonly userId: AuthUserId.Encoded
    readonly email: AuthEmail.Encoded
    readonly impersonatorName?: string | null | undefined
    readonly activeOrganizationId?: AuthOrganizationId.Encoded | null | undefined
    readonly expiresAt: DateTime.Utc
  }
}

/**
 * Better Auth's getSession answer, as far as it is read
 *
 * **Details**
 *
 * The part of Better Auth's `getSession` answer this driver reads: nobody, or a session and its user. Anything else in
 * it is ignored. Better Auth hands the session's end as a `Date`.
 *
 * @see {@link AuthSessionAnswer.Encoded} for input fields such as `session` and `userId`
 * @category models
 */
export const AuthSessionAnswer = S.OptionFromNullOr(
  S.Struct({
    session: S.Struct({
      userId: AuthUserId,
      activeOrganizationId: AuthSession.fields.activeOrganizationId,
      expiresAt: S.DateTimeUtcFromDate,
      impersonatorName: S.NonEmptyString.pipe(S.OptionFromOptionalNullOr)
    }),
    user: S.Struct({ email: AuthEmail })
  }).pipe(
    S.decodeTo(
      S.toType(AuthSession),
      SchemaTransformation.transform({
        decode: ({ session, user }) =>
          AuthSession.make({
            userId: session.userId,
            email: user.email,
            activeOrganizationId: session.activeOrganizationId,
            expiresAt: session.expiresAt,
            impersonatorName: session.impersonatorName
          }),
        encode: ({ userId, email, activeOrganizationId, expiresAt, impersonatorName }) => ({
          session: {
            userId,
            activeOrganizationId,
            expiresAt,
            impersonatorName
          },
          user: { email }
        })
      })
    )
  )
).pipe(
  $I.annotate("AuthSessionAnswer", { description: "Better Auth's getSession answer, as far as it is read" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeResult: S.encodeResult(schema)
  }))
)

export type AuthSessionAnswer = typeof AuthSessionAnswer.Type

export declare namespace AuthSessionAnswer {
  /**
   * The SDK answer with a session and its user, or null when nobody is signed in.
   *
   * @see {@link AuthSessionAnswer} for the schema that checks input fields such as `session` and `userId`
   * @category models
   */
  export type Encoded = {
    readonly session: {
      readonly userId: AuthUserId.Encoded
      readonly activeOrganizationId?: AuthOrganizationId.Encoded | null | undefined
      readonly expiresAt: Date
      readonly impersonatorName?: string | null | undefined
    }
    readonly user: { readonly email: AuthEmail.Encoded }
  } | null
}

/**
 * The session a `getSession` answer names, or none for nobody: what every construction of Better Auth hands its host,
 * whichever Worker built it. A value that is no such answer fails with the schema's issue.
 *
 * @category converting
 */
export const authSessionOf = (answer: unknown) => AuthSessionAnswer.decodeUnknownEffect(answer)

/**
 * The public half of one signing key, as a JSON Web Key
 *
 * **Details**
 *
 * The members of a public JWK that verify a signature: its key type and, by type, its curve and point or its
 * modulus and exponent. A private member is never read.
 *
 * @see {@link PublicSigningJwk.Encoded} for fields such as `kty` and `crv`
 * @category models
 */
export class PublicSigningJwk extends S.Opaque<PublicSigningJwk, { readonly brand: unique symbol }>()(
  S.Struct({
    kty: S.String.pipe(S.annotateKey({ description: "The key type: OKP, EC or RSA" })),
    crv: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The curve of an OKP or EC key" })),
    x: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The public point's x of an OKP or EC key" })),
    y: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The public point's y of an EC key" })),
    n: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The modulus of an RSA key" })),
    e: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The exponent of an RSA key" }))
  }).pipe($I.annotate("PublicSigningJwk", { description: "The public half of one signing key, as a JSON Web Key" }))
) {}

export declare namespace PublicSigningJwk {
  /**
   * The key type and the public members its type has.
   *
   * @see {@link PublicSigningJwk} for the schema that checks fields such as `kty` and `crv`
   * @category models
   */
  export interface Encoded {
    readonly kty: string
    readonly crv?: string
    readonly x?: string
    readonly y?: string
    readonly n?: string
    readonly e?: string
  }
}

/**
 * One signing key as Better Auth's JWT plugin stores it
 *
 * **Details**
 *
 * One row of the key table, read for what verifies a token: its id, which a token names as its `kid`, its {@link PublicSigningJwk}
 * and, once it is rotated out, when it expires. A row that does not read so verifies nothing.
 *
 * @see {@link StoredSigningKey.Encoded} for fields such as `id` and `publicKey`
 * @category models
 */
export class StoredSigningKey extends S.Opaque<StoredSigningKey, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The key's id, which a token it signed names as its kid" })),
    publicKey: S.fromJsonString(PublicSigningJwk).pipe(
      S.annotateKey({ description: "The public JWK, stored as JSON text" })
    ),
    expiresAt: S.DateTimeUtcFromDate.pipe(
      S.annotateKey({ description: "When the key stops verifying. None: it has not been rotated out" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("StoredSigningKey", { description: "One signing key as Better Auth's JWT plugin stores it" }))
) {}

export declare namespace StoredSigningKey {
  /**
   * The row's id, its public JWK as JSON text, and its expiry when it has one.
   *
   * @see {@link StoredSigningKey} for the schema that checks fields such as `id` and `publicKey`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly publicKey: string
    readonly expiresAt?: Date | null | undefined
  }
}

const maximumEndpointLength = 200

/**
 * The Better Auth endpoint a request is for, under the base path
 *
 * **Details**
 *
 * The endpoint a Better Auth request is for, relative to its base path (`/sign-in/email`): the one request detail a
 * span carries. Never its query or body.
 *
 * @see {@link AuthEndpoint.Encoded} for the auth endpoint supplied as a string
 * @category models
 */
export const AuthEndpoint = S.String.check(S.isMinLength(1), S.isMaxLength(maximumEndpointLength)).pipe(
  $I.annotate("AuthEndpoint", { description: "The Better Auth endpoint a request is for, under the base path" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type AuthEndpoint = typeof AuthEndpoint.Type

export declare namespace AuthEndpoint {
  /**
   * The endpoint text before schema decoding.
   *
   * @see {@link AuthEndpoint} for the schema that checks the auth endpoint supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** A secret long enough to sign sessions with. */
const SigningSecret = S.String.check(S.isMinLength(minimumSecretLength)).pipe(
  $I.annotate("SigningSecret", { description: "A signing secret that meets the minimum length requirement" })
)

const AuthSecretKind = LiteralKit(["Configured", "Ephemeral"]).pipe(
  $I.annotate("AuthSecretKind", { description: "Whether the signing secret is configured or ephemeral" })
)

class ConfiguredSecret extends S.Opaque<ConfiguredSecret, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthSecretKind.Enum.Configured),
    secret: S.Redacted(SigningSecret).pipe(
      S.annotateKey({ description: `The configured secret, ${minimumSecretLength} characters or more` })
    )
  }).pipe($I.annotate("ConfiguredSecret", { description: "Sessions are signed with the configured secret" }))
) {}

class EphemeralSecret extends S.Opaque<EphemeralSecret, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(AuthSecretKind.Enum.Ephemeral) }).pipe(
    $I.annotate("EphemeralSecret", {
      description: "Development only: a random secret for this process, so sessions end when it restarts"
    })
  )
) {}

/**
 * How sessions are signed
 *
 * **Details**
 *
 * How sessions are signed: with the configured secret, or, in development only, with a random one made for this
 * process.
 *
 * @see {@link AuthSecret.Encoded} for the input alternatives `Configured.Encoded` and `Ephemeral.Encoded`
 * @category models
 */
export const AuthSecret = AuthSecretKind.mapMembers(() => Tuple.make(ConfiguredSecret, EphemeralSecret)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("AuthSecret", { description: "How sessions are signed" })
)

export type AuthSecret = typeof AuthSecret.Type

export declare namespace AuthSecret {
  /**
   * Sessions are signed with the configured secret.
   *
   * @category models
   */
  export type Configured = Extract<AuthSecret, { readonly kind: "Configured" }>
  /**
   * Development only: a random secret for this process.
   *
   * @category models
   */
  export type Ephemeral = Extract<AuthSecret, { readonly kind: "Ephemeral" }>
  /**
   * The tagged signing choice supplied to the driver.
   *
   * @see {@link AuthSecret} for the schema that distinguishes the cases `Configured.Encoded` and `Ephemeral.Encoded`
   * @category models
   */
  export type Encoded = Configured.Encoded | Ephemeral.Encoded
  /**
   * The configured signing case's encoded representation.
   *
   * @category models
   */
  export namespace Configured {
    /**
     * The configured case carries a redacted signing secret.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Configured"
      readonly secret: Redacted.Redacted<string>
    }
  }
  /**
   * The development signing case's encoded representation.
   *
   * @category models
   */
  export namespace Ephemeral {
    /**
     * The ephemeral case requests a process-local signing secret.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Ephemeral"
    }
  }
}

/**
 * The secret policy: a configured secret that meets the minimum length is used; none, or a shorter one, fails in
 * production and is `ephemeral` in development.
 *
 * @category constructors
 */
export const resolveAuthSecret = (
  settings: Pick<BetterAuthSettings, "secret" | "production">
): Result.Result<AuthSecret, BetterAuthConfigError> => {
  const configured = O.flatMap(settings.secret, (secret) => ConfiguredSecret.makeOption({ secret }))
  if (O.isSome(configured)) return Result.succeed(configured.value)
  if (settings.production) {
    return Result.fail(
      BetterAuthConfigError.make({ problem: O.isNone(settings.secret) ? "MissingSecret" : "ShortSecret" })
    )
  }
  return Result.succeed(EphemeralSecret.make({}))
}

const defaultBasePath = Effect.succeed("/api/auth")
const defaultSkipTrailingSlashes = Effect.succeed(false)

const AuthBasePath = S.String.check(S.isPattern(/^(?:\/[\s\S]*[^/])?$/u)).pipe(
  $I.annotate("AuthBasePath", { description: "An empty root or a slash-prefixed path without trailing slashes" })
)

/** A path's trailing slashes cut: `/api/auth/` reads `/api/auth`. */
const withoutTrailingSlashes = Str.replace(/\/+$/, "")

/**
 * A route's path without its trailing slashes
 *
 * **Details**
 *
 * A route's path as Better Auth matches it: without its trailing slashes, so `/api/auth/` and `/api/auth` are one path.
 *
 * @see {@link RoutePath.Encoded} for the route path supplied as a string
 * @category models
 */
export const RoutePath = S.String.pipe(
  S.decode(
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.transform(withoutTrailingSlashes),
      encode: SchemaGetter.passthrough<string>()
    })
  ),
  $I.annotate("RoutePath", { description: "A route's path without its trailing slashes" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type RoutePath = typeof RoutePath.Type

export declare namespace RoutePath {
  /**
   * The route path text before trailing slashes are removed.
   *
   * @see {@link RoutePath} for the schema that checks the route path supplied as a string
   * @category models
   */
  export type Encoded = string
}

const AuthBasePathFromOptions = S.NullishOr(S.String).pipe(
  S.annotateKey({ description: "The path under which Better Auth serves its endpoints" }),
  S.optionalKey,
  S.decodeTo(AuthBasePath, {
    decode: SchemaGetter.transformOptional<string, string | null | undefined>(
      flow(O.flatMap(O.fromNullishOr), O.map(flow(withoutTrailingSlashes, Str.replace(/^(?=[^/])/, "/"))))
    ).pipe(SchemaGetter.compose(SchemaGetter.withDefault(defaultBasePath))),
    encode: SchemaGetter.passthrough()
  })
)

/**
 * Better Auth options read by the driver
 *
 * **Details**
 *
 * The library's resolved options for route tracing.
 *
 * @see {@link AuthDriverOptions.Encoded} for the `basePath` and `advanced` fields
 * @category models
 */
export class AuthDriverOptions extends S.Opaque<AuthDriverOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    basePath: AuthBasePathFromOptions,
    advanced: S.Struct({
      skipTrailingSlashes: S.Boolean.pipe(
        S.annotateKey({ description: "Whether the SDK allows either trailing-slash form" }),
        S.optional
      )
    }).pipe(S.annotateKey({ description: "The SDK's advanced routing options" }), S.optional)
  }).pipe(
    S.decodeTo(
      S.Struct({
        basePath: AuthBasePath.pipe(S.withConstructorDefault(defaultBasePath)),
        skipTrailingSlashes: S.Boolean.pipe(S.withConstructorDefault(defaultSkipTrailingSlashes))
      }),
      SchemaTransformation.transform({
        decode: ({ basePath, advanced }) => ({ basePath, skipTrailingSlashes: advanced?.skipTrailingSlashes === true }),
        encode: ({ basePath, skipTrailingSlashes }) =>
          skipTrailingSlashes ? { basePath, advanced: { skipTrailingSlashes } } : { basePath }
      })
    ),
    $I.annotate("AuthDriverOptions", { description: "Better Auth options read by the driver" })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}

export declare namespace AuthDriverOptions {
  /**
   * The SDK options for base path and trailing-slash matching.
   *
   * @see {@link AuthDriverOptions} for the schema that checks the `basePath` and `advanced` fields
   * @category models
   */
  export interface Encoded {
    readonly basePath?: string | null | undefined
    readonly advanced?: { readonly skipTrailingSlashes?: boolean | undefined } | undefined
  }
}
