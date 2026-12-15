/**
 * The pairing of one evidence row with the verified source-text anchor it rests on, and the stable digest that names
 * that pairing.
 *
 * **Details**
 *
 * A manifestation records a receipt of an earlier verification; using it at runtime still requires verifying the
 * anchor again against canonical source text.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import { Sha256Hex } from "@beep/schema/Sha256"
import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

import type { IdCodec, SchemaIdentity } from "../Factory/FactoryModel.ts"
import { canonicalJsonResult } from "../internal/canonicalJson.ts"

const manifestationEncodingVersion = "evidence-verification-manifestation/v1"

/**
 * Builds the evidence verification manifestation schemas over a caller-supplied evidence id schema.
 *
 * **Details**
 *
 * Returns `EvidenceVerificationManifestationKey`, a branded SHA-256 hex digest, and
 * `EvidenceVerificationManifestationSchema`, one evidence id paired with its verified anchor receipt. Both are named
 * with the caller's `identity`. Compute a key with {@link makeEvidenceVerificationManifestationKey}.
 *
 * **Example** (Binding a manifestation to a local evidence id)
 *
 * ```ts
 * import { makeEvidenceVerification } from "@beep/epistemics/EvidenceVerification/EvidenceVerificationModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * const { EvidenceVerificationManifestationSchema } = makeEvidenceVerification({
 *   identity: Identity.make("@beep/scratch"),
 *   ids: { evidence: S.String.pipe(S.brand("EvidenceId")) }
 * })
 *
 * R.keys(EvidenceVerificationManifestationSchema.fields) // => ["evidenceId", "verifiedAnchor"]
 * ```
 *
 * @category constructors
 */
export const makeEvidenceVerification = <EvidenceId extends IdCodec>(config: {
  readonly identity: SchemaIdentity
  readonly ids: { readonly evidence: EvidenceId }
}) => {
  const { identity, ids } = config

  return {
    EvidenceVerificationManifestationKey: Sha256Hex.pipe(
      S.brand("EvidenceVerificationManifestationKey"),
      identity.annotate("EvidenceVerificationManifestationKey", {
        description:
          "SHA-256 digest naming one exact evidence id and verified source-text anchor within an organization."
      })
    ),
    EvidenceVerificationManifestationSchema: S.Struct({
      evidenceId: ids.evidence.annotateKey({
        description: "Existing epistemic evidence row bound to the verified anchor."
      }),
      verifiedAnchor: TextAnchorVerificationReceipt.pipe(
        S.annotateKey({
          description:
            "Persisted receipt for the exact source identity and UTF-16 anchor; runtime use requires re-verification."
        })
      )
    }).pipe(
      identity.annotate("EvidenceVerificationManifestation", {
        description: "One exact evidence id and verified source-text anchor pair."
      })
    )
  }
}

/**
 * Builds the digest functions over a caller-bound evidence verification manifestation schema.
 *
 * **Details**
 *
 * `evidenceVerificationManifestationKey` encodes the manifestation, serialises it as canonical JSON, prefixes the
 * encoding version line and returns the lowercase SHA-256 hex digest as the caller's key. A manifestation that does
 * not encode fails with its schema error, never with a key. `isEvidenceVerificationManifestationKey` recomputes the key and compares it.
 *
 * **Gotchas**
 *
 * The digest covers the encoded receipt, so a change to how the text package encodes an anchor or source identity
 * changes every key. A new format needs a new encoding version, never an edit to this one.
 *
 * **Example** (Checking a manifestation against its key)
 *
 * ```ts
 * import {
 *   makeEvidenceVerification,
 *   makeEvidenceVerificationManifestationKey
 * } from "@beep/epistemics/EvidenceVerification/EvidenceVerificationModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const schemas = makeEvidenceVerification({
 *   identity: Identity.make("@beep/scratch"),
 *   ids: { evidence: S.String.pipe(S.brand("EvidenceId")) }
 * })
 * const { isEvidenceVerificationManifestationKey } = makeEvidenceVerificationManifestationKey({
 *   EvidenceVerificationManifestation: schemas.EvidenceVerificationManifestationSchema,
 *   EvidenceVerificationManifestationKey: schemas.EvidenceVerificationManifestationKey
 * })
 *
 * typeof isEvidenceVerificationManifestationKey // => "function"
 * ```
 *
 * @category constructors
 */
export const makeEvidenceVerificationManifestationKey = <
  Manifestation extends S.Top & { readonly EncodingServices: never },
  Key
>(config: {
  readonly EvidenceVerificationManifestation: Manifestation
  readonly EvidenceVerificationManifestationKey: { readonly make: (digest: string) => Key }
}) => {
  const { EvidenceVerificationManifestation, EvidenceVerificationManifestationKey } = config
  const encodeManifestation = S.encodeResult(EvidenceVerificationManifestation)

  const evidenceVerificationManifestationKey = (
    manifestation: Manifestation["Type"]
  ): Result.Result<Key, S.SchemaError> =>
    Result.flatMap(encodeManifestation(manifestation), (encoded) =>
      Result.map(canonicalJsonResult(encoded), (canonical) =>
        EvidenceVerificationManifestationKey.make(
          bytesToHex(sha256(utf8ToBytes(`${manifestationEncodingVersion}\n${canonical}`)))
        )
      )
    )

  const isEvidenceVerificationManifestationKey: {
    (key: Key): (manifestation: Manifestation["Type"]) => Result.Result<boolean, S.SchemaError>
    (manifestation: Manifestation["Type"], key: Key): Result.Result<boolean, S.SchemaError>
  } = dual(2, (manifestation: Manifestation["Type"], key: Key): Result.Result<boolean, S.SchemaError> =>
    Result.map(evidenceVerificationManifestationKey(manifestation), (expected) => Eq.equals(expected, key))
  )

  return { evidenceVerificationManifestationKey, isEvidenceVerificationManifestationKey }
}
