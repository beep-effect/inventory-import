/**
 * The `@beep/sbom` `IdentityToken` contract served from the runner's OIDC token service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { IdentityTokenShape } from "@beep/sbom/IdentityToken"
import { IdentityToken, IdentityTokenError } from "@beep/sbom/IdentityToken"

import { OidcTokenIssuer } from "./OidcTokenIssuer.service.ts"

/**
 * Serves `@beep/sbom`'s `IdentityToken` contract from the runner's own OIDC token service, so signing an SBOM inside a
 * workflow needs no further wiring.
 *
 * **Details**
 *
 * `@beep/sbom` declares `IdentityToken` (one method, one audience, one redacted token) precisely so that signing does
 * not drag the Actions runtime into every consumer that only wants to emit an SBOM. This is the layer that closes the
 * inversion from the other side: it serves that contract from the runner's own OIDC token service
 * ({@link OidcTokenIssuer}).
 *
 * The audience is forwarded verbatim. A signer asks its identity contract for the audience its protocol requires (a
 * Sigstore signer asks for `sigstore`), so nothing here, and nothing in a consumer, needs to spell it.
 *
 * An `OidcTokenError` is rewrapped as `IdentityTokenError` with the original preserved structurally in `cause`, so a
 * refused exchange still says which audience it was minting for and why the runner declined: `reason: "Unavailable"`
 * almost always means the workflow is missing `permissions: id-token: write`.
 *
 * **Example** (Provide runner OIDC identity to an `IdentityToken` consumer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { ActionsIdentityToken } from "@beep/github-actions/ActionsIdentityToken"
 * import { OidcTokenIssuer } from "@beep/github-actions/OidcTokenIssuer"
 *
 * Layer.isLayer(ActionsIdentityToken.layer.pipe(Layer.provide(OidcTokenIssuer.layer))) // => true
 * ```
 *
 * @category layers
 */
export class ActionsIdentityToken {
  private constructor() {}

  /**
   * `IdentityToken` served by the runner's OIDC token service.
   *
   * **Details**
   *
   * Requires {@link OidcTokenIssuer} rather than composing `OidcTokenIssuer.layer` in, so an action that already wired
   * the issuer does not construct a second one.
   *
   * **Example** (Inspect the identity adapter layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionsIdentityToken } from "@beep/github-actions/ActionsIdentityToken"
   *
   * Layer.isLayer(ActionsIdentityToken.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<IdentityToken, never, OidcTokenIssuer> = OidcTokenIssuer.pipe(
    Effect.map((issuer) => {
      const token: IdentityTokenShape["token"] = (audience) =>
        issuer.token(audience).pipe(Effect.mapError((cause) => IdentityTokenError.make({ audience, cause })))
      return IdentityToken.of({ token })
    }),
    Layer.effect(IdentityToken)
  )
}
