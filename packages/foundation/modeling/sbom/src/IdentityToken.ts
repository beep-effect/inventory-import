/**
 * The inverted OIDC contract.
 *
 * **Details**
 *
 * Signing needs a workload identity token. Issuing one needs the Actions runtime — `ACTIONS_ID_TOKEN_REQUEST_URL`, the
 * runner's token service, a platform HTTP client — which lives in an effected GitHub Actions driver with a required
 * `@effect/platform-node` peer. Taking that edge would drag a platform peer into every consumer that only wanted to
 * emit an SBOM.
 *
 * So the dependency is inverted: this package declares the narrow contract it needs, a driver ships the layer that
 * implements it, and a consumer already holding a token uses `IdentityToken.layerStatic`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Raised when an identity token cannot be obtained.
 *
 * **Details**
 *
 * The audience is on the error because "which audience" is the first thing a caller checks when an exchange is refused
 * — a token minted for the wrong one fails at the certificate authority, far from here.
 *
 * **Example** (Inspect an identity exchange failure)
 *
 * ```ts
 * import { IdentityTokenError } from "@beep/sbom/IdentityToken"
 *
 * const error = IdentityTokenError.make({ audience: "sigstore", cause: "refused" })
 * error.message // => 'Could not obtain an identity token for the "sigstore" audience'
 * ```
 *
 * @see {@link IdentityTokenError.Encoded} for fields such as `_tag` and `audience`
 * @category errors
 */
export class IdentityTokenError extends S.TaggedError<IdentityTokenError, { readonly brand: unique symbol }>(
  $I.id("IdentityTokenError")
)(
  "IdentityTokenError",
  {
    /** The audience the token was requested for. */
    audience: S.String.pipe(S.annotateKey({ description: "The audience the token was requested for." })),
    /** The underlying failure, preserved structurally. */
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  {
    description: "Raised when an identity token cannot be obtained."
  }
) {
  static readonly is = S.is(IdentityTokenError)
  static readonly decodeEffect = S.decodeEffect(IdentityTokenError)
  static readonly encodeEffect = S.encodeEffect(IdentityTokenError)
  static readonly equivalence = S.toEquivalence(IdentityTokenError)

  /**
   * Explains which audience could not obtain a workload identity token.
   *
   * **Example** (Identify the refused audience)
   *
   * ```ts
   * import { IdentityTokenError } from "@beep/sbom/IdentityToken"
   *
   * IdentityTokenError.make({ audience: "sigstore", cause: "refused" }).message // => 'Could not obtain an identity token for the "sigstore" audience'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Could not obtain an identity token for the "${this.audience}" audience`
  }
}

export declare namespace IdentityTokenError {
  /**
   * `IdentityTokenError` as it is encoded.
   *
   * @see {@link IdentityTokenError} for the schema that checks fields such as `_tag` and `audience`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "IdentityTokenError"
    readonly audience: string
    readonly cause: S.Json
  }
}

/**
 * The contract: one method, one audience, one redacted token.
 *
 * **Details**
 *
 * Deliberately smaller than any issuer's own surface. An implementation may cache, may decode claims, may do neither —
 * none of that is this package's business, and a wider contract would make one issuer the only thing that could satisfy
 * it.
 *
 * @category services
 */
export interface IdentityTokenShape {
  /**
   * A workload identity token for `audience`.
   *
   * **Example** (Request a redacted workload token)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { IdentityToken } from "@beep/sbom/IdentityToken"
   *
   * const token = await Effect.runPromise(IdentityToken.makeTest().token("sigstore"))
   * Redacted.isRedacted(token) // => true
   * ```
   *
   * @category programs
   */
  readonly token: (audience: string) => Effect.Effect<Redacted.Redacted<string>, IdentityTokenError>
}

const TEST_TOKEN = "test-identity-token"

/**
 * A source of workload identity tokens (OIDC), the input a Sigstore signer needs to obtain a signing certificate.
 *
 * **Details**
 *
 * In GitHub Actions, provide a runtime issuer layer from an Actions driver. A consumer that already holds a token uses
 * `IdentityToken.layerStatic`; tests use `IdentityToken.layerTest`.
 *
 * **Example** (Build a static identity token layer for a signer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { IdentityToken } from "@beep/sbom/IdentityToken"
 *
 * const layer = IdentityToken.layerStatic("example-oidc-token")
 * Layer.isLayer(layer) // => true
 * ```
 *
 * @category services
 */
export class IdentityToken extends Context.Service<IdentityToken, IdentityTokenShape>()($I.id("IdentityToken")) {
  /**
   * A layer answering with a token the caller already holds.
   *
   * **Gotchas**
   *
   * For a consumer that obtained a token by some other route — a CI system that is not GitHub Actions, or a script that
   * exchanged one itself. The audience is **ignored**, so it is the caller's job to have minted the token for the
   * audience it will be used with; a layer cannot check that, and pretending otherwise would be theatre.
   *
   * **Example** (Provide a token already minted for Sigstore)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { IdentityToken } from "@beep/sbom/IdentityToken"
   *
   * const program = Effect.gen(function* () {
   *   const issuer = yield* IdentityToken
   *   const token = yield* issuer.token("sigstore")
   *   return Redacted.isRedacted(token)
   * })
   * void [program, IdentityToken.layerStatic("example-token")]
   * ```
   *
   * @category layers
   */
  static readonly layerStatic = (held: Redacted.Redacted<string> | string): Layer.Layer<IdentityToken> =>
    Layer.sync(IdentityToken, () => {
      const token: IdentityTokenShape["token"] = Effect.fn("IdentityToken.token")(function* (
        _audience: string
      ): Effect.fn.Return<Redacted.Redacted<string>, IdentityTokenError> {
        return P.isString(held) ? Redacted.make(held) : held
      })
      return IdentityToken.of({ token })
    })

  /**
   * An in-memory double.
   *
   * **Details**
   *
   * Unlike a signer double that dies, this one **answers**: a fabricated OIDC token is a real answer to "give me a
   * token" in a test, where a fabricated signature would be a lie about cryptography.
   *
   * **Example** (Inspect the default token double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { IdentityToken } from "@beep/sbom/IdentityToken"
   *
   * const token = await Effect.runPromise(IdentityToken.makeTest().token("sigstore"))
   * Redacted.isRedacted(token) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<IdentityTokenShape>): IdentityTokenShape => {
    const token: IdentityTokenShape["token"] =
      P.isNotUndefined(overrides) && P.isNotUndefined(overrides.token)
        ? overrides.token
        : () => Effect.succeed(Redacted.make(TEST_TOKEN))
    return { token }
  }

  /**
   * `IdentityToken.makeTest` behind a `Layer`.
   *
   * **Example** (Supply the in-memory issuer through a layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Redacted from "effect/Redacted"
   *
   * import { IdentityToken } from "@beep/sbom/IdentityToken"
   *
   * const program = Effect.gen(function* () {
   *   const issuer = yield* IdentityToken
   *   const token = yield* issuer.token("sigstore")
   *   return Redacted.isRedacted(token)
   * })
   * void [program, IdentityToken.layerTest()]
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<IdentityTokenShape>): Layer.Layer<IdentityToken> =>
    Layer.sync(IdentityToken, () => {
      const built = IdentityToken.makeTest(overrides)
      const token: IdentityTokenShape["token"] = built.token
      return IdentityToken.of({ token })
    })
}
