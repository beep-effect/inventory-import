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

import type { BetterAuthSettings } from "./BetterAuth.config.ts"
import { BetterAuthConfigError } from "./BetterAuth.errors.ts"
import { $BetterAuthId } from "./internal/identity.ts"
import { minimumSecretLength } from "./internal/signingSecret.ts"

const $I = $BetterAuthId.create("BetterAuthSession")

/** The text of an id Better Auth stores: 1 to 64 letters, digits, `_` or `-`. */
const IdText = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/))

/**
 * Better Auth's account id: who signed in. A host decodes it into its own id type.
 *
 * @category ids
 */
export const AuthUserId = IdText.pipe(
  S.brand("AuthUserId"),
  $I.annoteSchema("AuthUserId", { description: "Better Auth's account id: who signed in" })
)

/**
 * The decoded value of `AuthUserId`.
 *
 * @category ids
 */
export type AuthUserId = typeof AuthUserId.Type

/**
 * `AuthUserId` : its text, without the brand.
 *
 * @category ids
 */
export declare namespace AuthUserId {
  export type Encoded = string
}

/**
 * Better Auth's organization id: the organization a session last chose.
 *
 * @category ids
 */
export const AuthOrganizationId = IdText.pipe(
  S.brand("AuthOrganizationId"),
  $I.annoteSchema("AuthOrganizationId", { description: "Better Auth's organization id" })
)

/**
 * The decoded value of `AuthOrganizationId`.
 *
 * @category ids
 */
export type AuthOrganizationId = typeof AuthOrganizationId.Type

/**
 * `AuthOrganizationId` : its text, without the brand.
 *
 * @category ids
 */
export declare namespace AuthOrganizationId {
  export type Encoded = string
}

/** Addresses the kit's `Email` reads, for a generator: its own checks cannot steer one. */
const GeneratedAddress = S.String.check(S.isPattern(/^[a-z][a-z0-9]{0,15}@[a-z]{1,12}\.(test|com)$/))

/**
 * The email an account signs in with: the kit's `Email`, trimmed, lower case and checked, held as a `Redacted` from
 * Better Auth's answer to the screen and the SQL bind, so no log or failure prints it. Better Auth stores every email
 * lower case, so the text inside is the stored one. Opened only at Better Auth's edge, where its client is called.
 *
 * @category schemas
 */
export const AuthEmail = Email.pipe(
  S.decodeTo(
    S.declare(S.is(Email), {
      toCodecArbitrary: () =>
        S.link<Email>()(GeneratedAddress, {
          decode: SchemaGetter.transformEffect((text) =>
            S.decodeEffect(Email)(text).pipe(Effect.mapError((error) => error.issue))
          ),
          encode: SchemaGetter.forbiddenEncoding
        })
    })
  ),
  $I.annoteSchema("AuthEmail", { description: "The email an account signs in with" })
)

/**
 * The decoded value of `AuthEmail`: the kit's `Email`.
 *
 * @category models
 */
export type AuthEmail = typeof AuthEmail.Type

/**
 * `AuthEmail` on the wire.
 *
 * @category models
 */
export declare namespace AuthEmail {
  export type Encoded = string
}

/**
 * What a valid session cookie says: whose it is, which organization they are working in, and when the session ends
 * unless it is renewed first.
 *
 * @category schemas
 */
export class AuthSession extends S.Opaque<AuthSession, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: AuthUserId.pipe(S.annotateKey({ description: "Who signed in" })),
    email: AuthEmail.pipe(S.annotateKey({ description: "The email the person signed in with, for the account menu" })),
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
    $I.annoteSchema("AuthSession", {
      description: "What a valid session cookie says: whose it is, where they work, and when it ends"
    })
  )
) {}

/**
 * `AuthSession` on the wire.
 *
 * @category schemas
 */
export declare namespace AuthSession {
  export interface Encoded {
    readonly userId: AuthUserId.Encoded
    readonly email: AuthEmail.Encoded
    readonly activeOrganizationId?: AuthOrganizationId.Encoded | null | undefined
    readonly expiresAt: DateTime.Utc
  }
}

/**
 * The part of Better Auth's `getSession` answer this driver reads: nobody, or a session and its user. Anything else in
 * it is ignored. Better Auth hands the session's end as a `Date`.
 *
 * @category schemas
 */
export const AuthSessionAnswer = S.OptionFromNullOr(
  S.Struct({
    session: S.Struct({
      userId: AuthUserId,
      activeOrganizationId: AuthSession.fields.activeOrganizationId,
      expiresAt: S.DateTimeUtcFromDate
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
            expiresAt: session.expiresAt
          }),
        encode: ({ userId, email, activeOrganizationId, expiresAt }) => ({
          session: { userId, activeOrganizationId, expiresAt },
          user: { email }
        })
      })
    )
  )
).pipe($I.annoteSchema("AuthSessionAnswer", { description: "Better Auth's getSession answer, as far as it is read" }))

/**
 * The decoded value of `AuthSessionAnswer`.
 *
 * @category models
 */
export type AuthSessionAnswer = typeof AuthSessionAnswer.Type

/**
 * `AuthSessionAnswer` as Better Auth hands it: nobody (`null`), or a session and its user.
 *
 * @category models
 */
export declare namespace AuthSessionAnswer {
  export type Encoded = {
    readonly session: {
      readonly userId: AuthUserId.Encoded
      readonly activeOrganizationId?: AuthOrganizationId.Encoded | null | undefined
      readonly expiresAt: Date
    }
    readonly user: { readonly email: AuthEmail.Encoded }
  } | null
}

/**
 * The session a `getSession` answer names, or none for nobody: what every construction of Better Auth hands its host,
 * whichever Worker built it. A value that is no such answer fails with the schema's issue.
 *
 * @category behaviour
 */
export const authSessionOf = (answer: unknown) => S.decodeUnknownEffect(AuthSessionAnswer)(answer)

const maximumEndpointLength = 200

/**
 * The endpoint a Better Auth request is for, relative to its base path (`/sign-in/email`): the one request detail a
 * span carries. Never its query or body.
 *
 * @category schemas
 */
export const AuthEndpoint = S.String.check(S.isMinLength(1), S.isMaxLength(maximumEndpointLength)).pipe(
  $I.annoteSchema("AuthEndpoint", { description: "The Better Auth endpoint a request is for, under the base path" })
)

/**
 * The decoded value of `AuthEndpoint`.
 *
 * @category models
 */
export type AuthEndpoint = typeof AuthEndpoint.Type

/**
 * `AuthEndpoint` on the wire.
 *
 * @category models
 */
export declare namespace AuthEndpoint {
  export type Encoded = string
}

/** A secret long enough to sign sessions with: 32 characters or more. */
const SigningSecret = S.String.check(S.isMinLength(minimumSecretLength)).pipe(
  $I.annoteSchema("SigningSecret", { description: `A secret of ${minimumSecretLength} characters or more` })
)

const AuthSecretKind = LiteralKit(["configured", "ephemeral"]).pipe(
  $I.annoteSchema("AuthSecretKind", { description: "Whether the signing secret is configured or ephemeral" })
)

class ConfiguredSecret extends S.Opaque<ConfiguredSecret, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthSecretKind.Enum.configured),
    secret: S.Redacted(SigningSecret).pipe(
      S.annotateKey({ description: `The configured secret, ${minimumSecretLength} characters or more` })
    )
  }).pipe($I.annoteSchema("ConfiguredSecret", { description: "Sessions are signed with the configured secret" }))
) {}

class EphemeralSecret extends S.Opaque<EphemeralSecret, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(AuthSecretKind.Enum.ephemeral) }).pipe(
    $I.annoteSchema("EphemeralSecret", {
      description: "Development only: a random secret for this process, so sessions end when it restarts"
    })
  )
) {}

/**
 * How sessions are signed: with the configured secret, or, in development only, with a random one made for this
 * process.
 *
 * @category schemas
 */
export const AuthSecret = AuthSecretKind.mapMembers(() => Tuple.make(ConfiguredSecret, EphemeralSecret)).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("AuthSecret", { description: "How sessions are signed" })
)

/**
 * The decoded value of `AuthSecret`.
 *
 * @category models
 */
export type AuthSecret = typeof AuthSecret.Type

/**
 * Each case of `AuthSecret`, and `AuthSecret` on the wire.
 *
 * @category models
 */
export declare namespace AuthSecret {
  /** Sessions are signed with the configured secret. */
  export type Configured = Extract<AuthSecret, { readonly kind: "configured" }>
  /** Development only: a random secret for this process. */
  export type Ephemeral = Extract<AuthSecret, { readonly kind: "ephemeral" }>
  export type Encoded = Configured.Encoded | Ephemeral.Encoded
  export namespace Configured {
    export interface Encoded {
      readonly kind: "configured"
      readonly secret: Redacted.Redacted<string>
    }
  }
  export namespace Ephemeral {
    export interface Encoded {
      readonly kind: "ephemeral"
    }
  }
}

/**
 * The secret policy: a configured secret of 32 characters or more is used; none, or a shorter one, fails in
 * production and is `ephemeral` in development.
 *
 * @category behaviour
 */
export const resolveAuthSecret = (
  settings: Pick<BetterAuthSettings, "secret" | "production">
): Result.Result<AuthSecret, BetterAuthConfigError> => {
  const configured = O.flatMap(settings.secret, (secret) => ConfiguredSecret.makeOption({ secret }))
  if (O.isSome(configured)) return Result.succeed(configured.value)
  if (settings.production) {
    return Result.fail(
      BetterAuthConfigError.make({ problem: O.isNone(settings.secret) ? "missingSecret" : "shortSecret" })
    )
  }
  return Result.succeed(EphemeralSecret.make({}))
}

const defaultBasePath = Effect.succeed("/api/auth")
const defaultSkipTrailingSlashes = Effect.succeed(false)

const AuthBasePath = S.String.check(S.isPattern(/^(?:\/[\s\S]*[^/])?$/u)).pipe(
  $I.annoteSchema("AuthBasePath", { description: "An empty root or a slash-prefixed path without trailing slashes" })
)

/** A path's trailing slashes cut: `/api/auth/` reads `/api/auth`. */
const withoutTrailingSlashes = Str.replace(/\/+$/, "")

/**
 * A route's path as Better Auth matches it: without its trailing slashes, so `/api/auth/` and `/api/auth` are one path.
 *
 * @category schemas
 */
export const RoutePath = S.String.pipe(
  S.decode(
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.transform(withoutTrailingSlashes),
      encode: SchemaGetter.passthrough<string>()
    })
  ),
  $I.annoteSchema("RoutePath", { description: "A route's path without its trailing slashes" })
)

/**
 * The decoded value of `RoutePath`.
 *
 * @category models
 */
export type RoutePath = typeof RoutePath.Type

/**
 * `RoutePath` as it is written.
 *
 * @category models
 */
export declare namespace RoutePath {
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

/** The library's resolved options for route tracing.
 * @category schemas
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
    $I.annoteSchema("AuthDriverOptions", { description: "Better Auth options read by the driver" })
  )
) {}

/**
 * `AuthDriverOptions` as the library resolves them.
 *
 * @category schemas
 */
export declare namespace AuthDriverOptions {
  export interface Encoded {
    readonly basePath?: string | null | undefined
    readonly advanced?: { readonly skipTrailingSlashes?: boolean | undefined } | undefined
  }
}
