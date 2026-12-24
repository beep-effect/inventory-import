/**
 * The signed bundle, as a value.
 *
 * **Details**
 *
 * This module imports nothing from `@sigstore/*`, deliberately. A bundle is what crosses the seam to an attestation
 * upload, and it is what a verifier reads; neither should have to load Fulcio's transport to name the shape. The
 * media-type constants are therefore written out rather than re-exported from `@sigstore/bundle`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The Sigstore bundle media type this package produces.
 *
 * **Details**
 *
 * v0.3 with a single certificate — what `DSSEBundleBuilder` emits by default, and what GitHub's
 * `POST /repos/{owner}/{repo}/attestations` accepts.
 *
 * **Example** (Identify the emitted bundle format)
 *
 * ```ts
 * import { SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE } from "@beep/sbom/SigstoreBundle"
 *
 * SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE // => "application/vnd.dev.sigstore.bundle.v0.3+json"
 * ```
 *
 * @category constants
 */
export const SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE = "application/vnd.dev.sigstore.bundle.v0.3+json" as const

/**
 * The DSSE payload type for an in-toto statement, per the GitHub attestations specification.
 *
 * **Example** (Identify the signed statement payload)
 *
 * ```ts
 * import { IN_TOTO_PAYLOAD_TYPE } from "@beep/sbom/SigstoreBundle"
 *
 * IN_TOTO_PAYLOAD_TYPE // => "application/vnd.in-toto+json"
 * ```
 *
 * @category constants
 */
export const IN_TOTO_PAYLOAD_TYPE = "application/vnd.in-toto+json" as const

/**
 * A signed Sigstore bundle: the wire form of an attestation.
 *
 * **Details**
 *
 * `verificationMaterial` and `dsseEnvelope` are `unknown` because their shapes belong to the Sigstore protobuf
 * specifications ([sigstore_bundle.proto](https://github.com/sigstore/protobuf-specs/blob/main/protos/sigstore_bundle.proto)),
 * and re-declaring them here would be a second, drifting copy of a wire format this package does not own. The bundle is
 * opaque to everything that merely stores or forwards it.
 *
 * `mediaType` is carried through from what the builder produced rather than asserted — the version is the producer's
 * statement about the bundle, and a literal here would quietly lie the day a builder emits a different one.
 *
 * **Example** (Carry opaque signing material)
 *
 * ```ts
 * import { SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE, SigstoreBundle } from "@beep/sbom/SigstoreBundle"
 *
 * const bundle = SigstoreBundle.make({
 *   mediaType: SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE,
 *   verificationMaterial: {},
 *   dsseEnvelope: {}
 * })
 * bundle.mediaType // => "application/vnd.dev.sigstore.bundle.v0.3+json"
 * ```
 *
 * @see {@link SigstoreBundle.Encoded} for fields such as `mediaType` and `verificationMaterial`
 * @category models
 */
export class SigstoreBundle extends S.Opaque<SigstoreBundle, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The bundle's media type, usually {@link SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE}. */
    mediaType: S.String.pipe(
      S.annotateKey({
        description: "The bundle's media type, usually SIGSTORE_BUNDLE_V0_3_MEDIA_TYPE."
      })
    ),
    /** The certificate and transparency-log entries a verifier checks. */
    verificationMaterial: S.Unknown.pipe(
      S.annotateKey({
        description: "The certificate and transparency-log entries a verifier checks."
      })
    ),
    /** The signed DSSE envelope carrying the statement. */
    dsseEnvelope: S.Unknown.pipe(S.annotateKey({ description: "The signed DSSE envelope carrying the statement." }))
  }).pipe($I.annotate("SigstoreBundle", { description: "A signed Sigstore bundle: the wire form of an attestation." }))
) {
  static readonly is = S.is(SigstoreBundle)
  static readonly decodeEffect = S.decodeEffect(SigstoreBundle)
  static readonly encodeEffect = S.encodeEffect(SigstoreBundle)
  static readonly equivalence = S.toEquivalence(SigstoreBundle)
}

export declare namespace SigstoreBundle {
  /**
   * `SigstoreBundle` as it is encoded.
   *
   * @see {@link SigstoreBundle} for the schema that checks fields such as `mediaType` and `verificationMaterial`
   * @category models
   */
  export interface Encoded {
    readonly mediaType: string
    readonly verificationMaterial: unknown
    readonly dsseEnvelope: unknown
  }
}
