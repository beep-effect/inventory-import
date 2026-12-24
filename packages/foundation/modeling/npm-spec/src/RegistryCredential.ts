/**
 * The closed registry authentication union: a bearer token or an encoded basic-auth pair, both redacted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"

import { $I } from "./internal/identity.ts"

/**
 * A basic-auth username contains the credential separator.
 *
 * **Example** (Inspect a rejected username)
 *
 * ```ts
 * import { InvalidBasicAuthUsernameError } from "@beep/npm-spec/RegistryCredential"
 *
 * const error = InvalidBasicAuthUsernameError.make({ message: "A basic-auth username cannot contain a colon" })
 * void error.message
 * ```
 *
 * @see {@link InvalidBasicAuthUsernameError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class InvalidBasicAuthUsernameError extends S.TaggedError<
  InvalidBasicAuthUsernameError,
  { readonly brand: unique symbol }
>($I.id("InvalidBasicAuthUsernameError"))(
  "InvalidBasicAuthUsernameError",
  { message: S.String },
  {
    description: "A basic-auth username contains the credential separator."
  }
) {}

export declare namespace InvalidBasicAuthUsernameError {
  /**
   * `InvalidBasicAuthUsernameError` as it is encoded.
   *
   * @see {@link InvalidBasicAuthUsernameError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidBasicAuthUsernameError"
    readonly message: string
  }
}

/**
 * A structural bearer-token credential boundary.
 *
 * **Details**
 *
 * Models npm's `_authToken` bearer token as a redacted string.
 *
 * **Example** (Construct a redacted bearer credential)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { TokenCredential } from "@beep/npm-spec/RegistryCredential"
 *
 * TokenCredential.make({ kind: "Token", token: Redacted.make("example-token") })
 * ```
 *
 * @see {@link TokenCredential.Encoded} for the `kind` and `token` fields
 * @category models
 */
export class TokenCredential extends S.Opaque<TokenCredential, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Token").pipe(S.annotateKey({ description: "Bearer-token authentication." })),
    /** The token, verbatim. Never written to argv. */
    token: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "The redacted bearer token, never written to argv." })
    )
  }).pipe($I.annotate("TokenCredential", { description: "A structural bearer-token credential boundary." }))
) {}

export declare namespace TokenCredential {
  /**
   * `TokenCredential` as it is encoded.
   *
   * @see {@link TokenCredential} for the schema that checks the `kind` and `token` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Token"
    readonly token: Redacted.Redacted<string>
  }
}

/**
 * A structural encoded basic-auth credential boundary.
 *
 * **Details**
 *
 * Carries base64-encoded `user:password` as stored in npm's `_auth` without decoding secrets unnecessarily.
 *
 * **Example** (Carry an already encoded basic credential)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { BasicCredential } from "@beep/npm-spec/RegistryCredential"
 *
 * BasicCredential.make({ kind: "Basic", encoded: Redacted.make("dXNlcjpwYXNz") })
 * ```
 *
 * @see {@link BasicCredential.Encoded} for the `kind` and `encoded` fields
 * @category models
 */
export class BasicCredential extends S.Opaque<BasicCredential, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Basic").pipe(S.annotateKey({ description: "HTTP basic authentication." })),
    /** Base64 of `user:password`, exactly as it belongs in an npmrc `_auth`. */
    encoded: S.Redacted(S.String).pipe(
      S.annotateKey({ description: "Redacted base64 of user:password, used verbatim." })
    )
  }).pipe($I.annotate("BasicCredential", { description: "A structural encoded basic-auth credential boundary." }))
) {}

export declare namespace BasicCredential {
  /**
   * `BasicCredential` as it is encoded.
   *
   * @see {@link BasicCredential} for the schema that checks the `kind` and `encoded` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Basic"
    readonly encoded: Redacted.Redacted<string>
  }
}

/**
 * The credential kind determines both npmrc key and HTTP scheme.
 *
 * **Details**
 *
 * Closed tagged union of {@link TokenCredential} and {@link BasicCredential}.
 *
 * **Example** (Recognize the bearer authentication case)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { RegistryCredential, TokenCredential } from "@beep/npm-spec/RegistryCredential"
 *
 * const credential = TokenCredential.make({ kind: "Token", token: Redacted.make("example-token") })
 * RegistryCredential.guards.Token(credential)
 * ```
 *
 * @see {@link RegistryCredential.Encoded} for the input alternatives `TokenCredential.Encoded` and `BasicCredential.Encoded`
 * @category models
 */
export const RegistryCredential = S.Union([TokenCredential, BasicCredential]).pipe(
  $I.annotate("RegistryCredential", {
    description: "The credential kind determines both npmrc key and HTTP scheme."
  }),
  S.toTaggedUnion("kind")
)

export type RegistryCredential = typeof RegistryCredential.Type
export declare namespace RegistryCredential {
  /**
   * `RegistryCredential` as it is encoded.
   *
   * @see {@link RegistryCredential} for the schema that distinguishes the cases `TokenCredential.Encoded` and `BasicCredential.Encoded`
   * @category models
   */
  export type Encoded = TokenCredential.Encoded | BasicCredential.Encoded
}

/**
 * Construct a {@link BasicCredential} from a username and redacted password.
 *
 * **Details**
 *
 * Refuses any username containing `:` because basic auth separates username and password on the first colon.
 *
 * @category constructors
 */
export const basicCredentialFromPair: {
  /**
   * Data-first: encode a username and redacted password in one call.
   *
   * **Example** (Encode a username and redacted password)
   *
   * ```ts
   * import * as Redacted from "effect/Redacted"
   * import { basicCredentialFromPair } from "@beep/npm-spec/RegistryCredential"
   *
   * void basicCredentialFromPair("user", Redacted.make("pass:word"))
   * ```
   */
  (username: string, password: Redacted.Redacted<string>): Effect.Effect<BasicCredential, InvalidBasicAuthUsernameError>
  /**
   * Data-last: fix the redacted password and return an encoder over a username.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Redacted from "effect/Redacted"
   * import { basicCredentialFromPair } from "@beep/npm-spec/RegistryCredential"
   *
   * void pipe("user", basicCredentialFromPair(Redacted.make("pass:word")))
   * ```
   */
  (
    password: Redacted.Redacted<string>
  ): (username: string) => Effect.Effect<BasicCredential, InvalidBasicAuthUsernameError>
} = dual(
  2,
  (
    username: string,
    password: Redacted.Redacted<string>
  ): Effect.Effect<BasicCredential, InvalidBasicAuthUsernameError> =>
    Effect.suspend(() => {
      if (Str.includes(":")(username)) {
        return Effect.fail(
          InvalidBasicAuthUsernameError.make({ message: "A basic-auth username cannot contain a colon" })
        )
      }
      return Effect.succeed(
        BasicCredential.make({
          kind: "Basic",
          encoded: Redacted.make(Base64.encode(A.join([username, Redacted.value(password)], ":")))
        })
      )
    }).pipe(Effect.withSpan("RegistryCredential.basicCredentialFromPair"))
)
