/**
 * The contract of RDF dataset canonicalization: the requests, results and failure of a service that writes a dataset
 * as canonical text and fingerprints it. A driver implements it; this module holds no engine.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Dataset } from "@beep/rdf/Rdf"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { Sha256Hex } from "@beep/schema/Sha256"

import { $I } from "../internal/identity.ts"
import { serviceContractMetadata } from "../internal/serviceContractMetadata.ts"

const contractMetadata = serviceContractMetadata({
  specifications: [{ name: "RDF Dataset Canonicalization 1.0", disposition: "Normative" }],
  equivalenceBasis: "Canonical text and fingerprint equality.",
  representations: [{ kind: "RDF/JS" }, { kind: "TriG" }],
  canonicalizationRequired: true,
  implementationNotes: [
    "rdfc-1.0 is the graph-safe canonicalization algorithm for semantic identity and fingerprinting.",
    "lexical-sort-v1 remains a deterministic fallback for non-semantic ordering workflows only."
  ]
})

/**
 * Canonicalization algorithm name with an explicit graph-safe default and lexical fallback.
 *
 * **Details**
 *
 * `rdfc-1.0` is the W3C algorithm, safe for semantic identity and fingerprints. `lexical-sort-v1` only orders lines,
 * for workflows that need a stable order and no graph identity.
 *
 * **Example** (Check an algorithm name)
 *
 * ```ts
 * import { CanonicalizationAlgorithm } from "@beep/semantic-web/services/canonicalization"
 *
 * CanonicalizationAlgorithm.is["rdfc-1.0"]("rdfc-1.0") // => true
 * ```
 *
 * @category models
 */
// literal-case: rdfc-1.0 is the W3C algorithm's name, and both names are the wire values a request carries
export const CanonicalizationAlgorithm = LiteralKit(["rdfc-1.0", "lexical-sort-v1"]).pipe(
  $I.annotate("CanonicalizationAlgorithm", {
    description: "Canonicalization algorithm name with an explicit graph-safe default and lexical fallback."
  })
)

export type CanonicalizationAlgorithm = typeof CanonicalizationAlgorithm.Type

export declare namespace CanonicalizationAlgorithm {
  /**
   * Encoded string literal for {@link CanonicalizationAlgorithm}.
   *
   * @category models
   */
  export type Encoded = "rdfc-1.0" | "lexical-sort-v1"
}

/**
 * Canonicalization error reason.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { CanonicalizationErrorReason } from "@beep/semantic-web/services/canonicalization"
 *
 * CanonicalizationErrorReason.is.UnsupportedAlgorithm("UnsupportedAlgorithm") // => true
 * ```
 *
 * @category models
 */
export const CanonicalizationErrorReason = LiteralKit([
  "WorkLimitExceeded",
  "UnsupportedAlgorithm",
  "CanonicalizationFailure",
  "FingerprintFailure"
]).pipe(
  $I.annotate("CanonicalizationErrorReason", {
    description: "Canonicalization error reason.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "CanonicalizationErrorReason",
      overview: "Canonicalization error reason."
    })
  })
)

export type CanonicalizationErrorReason = typeof CanonicalizationErrorReason.Type

export declare namespace CanonicalizationErrorReason {
  /**
   * Encoded string literal for {@link CanonicalizationErrorReason}.
   *
   * @category models
   */
  export type Encoded = "WorkLimitExceeded" | "UnsupportedAlgorithm" | "CanonicalizationFailure" | "FingerprintFailure"
}

/**
 * Typed canonicalization error.
 *
 * **Example** (Refuse an algorithm)
 *
 * ```ts
 * import { CanonicalizationError } from "@beep/semantic-web/services/canonicalization"
 *
 * const error = CanonicalizationError.make({
 *   reason: "UnsupportedAlgorithm",
 *   message: "Only rdfc-1.0 is accepted for graph-safe fingerprints."
 * })
 * error.reason // => "UnsupportedAlgorithm"
 * ```
 *
 * @category errors
 */
export class CanonicalizationError extends S.TaggedError<CanonicalizationError, { readonly brand: unique symbol }>(
  $I.id("CanonicalizationError")
)(
  "CanonicalizationError",
  {
    reason: CanonicalizationErrorReason,
    message: S.String
  },
  {
    description: "Typed canonicalization error.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "CanonicalizationError",
      overview: "Typed canonicalization error."
    })
  }
) {
  static readonly equivalence = S.toEquivalence(CanonicalizationError)
}

export declare namespace CanonicalizationError {
  /**
   * Wire shape of a {@link CanonicalizationError}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CanonicalizationError"
    readonly reason: CanonicalizationErrorReason.Encoded
    readonly message: string
  }
}

// One request names a dataset, the algorithm and an optional bound on the work, whether it asks for the canonical
// text or for the fingerprint.
const datasetRequestFields = {
  dataset: Dataset,
  algorithm: CanonicalizationAlgorithm,
  workLimit: S.OptionFromOptionalKey(S.Natural).pipe(S.withConstructorDefault(Effect.succeedNone))
}

/**
 * Dataset canonicalization request.
 *
 * **Details**
 *
 * `workLimit`, when given, bounds the work an engine may spend before it refuses with `WorkLimitExceeded`.
 *
 * **Example** (Decode a request for an empty dataset)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CanonicalizeDatasetRequest } from "@beep/semantic-web/services/canonicalization"
 *
 * const request = CanonicalizeDatasetRequest.decodeUnknownResult({ dataset: { quads: [] }, algorithm: "rdfc-1.0" })
 * Result.isSuccess(request) // => true
 * ```
 *
 * @category models
 */
export class CanonicalizeDatasetRequest extends S.Opaque<
  CanonicalizeDatasetRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct(datasetRequestFields).pipe(
    $I.annotate("CanonicalizeDatasetRequest", {
      description: "Dataset canonicalization request.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "CanonicalizeDatasetRequest",
        overview: "Request to canonicalize an RDF dataset."
      })
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(CanonicalizeDatasetRequest)
  static readonly decodeResult = S.decodeResult(CanonicalizeDatasetRequest)
  static readonly encodeResult = S.encodeResult(CanonicalizeDatasetRequest)
  static readonly encodeEffect = S.encodeEffect(CanonicalizeDatasetRequest)
}

export declare namespace CanonicalizeDatasetRequest {
  /**
   * Wire shape of a {@link CanonicalizeDatasetRequest}.
   *
   * @category models
   */
  export interface Encoded {
    readonly dataset: Dataset.Encoded
    readonly algorithm: CanonicalizationAlgorithm.Encoded
    readonly workLimit?: number
  }
}

/**
 * Dataset fingerprint request.
 *
 * **Example** (Make a fingerprint request)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { FingerprintDatasetRequest } from "@beep/semantic-web/services/canonicalization"
 *
 * const request = FingerprintDatasetRequest.make({ dataset: makeDataset([]), algorithm: "lexical-sort-v1" })
 * HashSet.size(request.dataset.quads) // => 0
 * ```
 *
 * @category models
 */
export class FingerprintDatasetRequest extends S.Opaque<FingerprintDatasetRequest, { readonly brand: unique symbol }>()(
  S.Struct(datasetRequestFields).pipe(
    $I.annotate("FingerprintDatasetRequest", {
      description: "Dataset fingerprint request.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "FingerprintDatasetRequest",
        overview: "Request to fingerprint an RDF dataset."
      })
    })
  )
) {
  static readonly decodeResult = S.decodeResult(FingerprintDatasetRequest)
  static readonly encodeResult = S.encodeResult(FingerprintDatasetRequest)
  static readonly encodeEffect = S.encodeEffect(FingerprintDatasetRequest)
}

export declare namespace FingerprintDatasetRequest {
  /**
   * Wire shape of a {@link FingerprintDatasetRequest}.
   *
   * @category models
   */
  export interface Encoded {
    readonly dataset: Dataset.Encoded
    readonly algorithm: CanonicalizationAlgorithm.Encoded
    readonly workLimit?: number
  }
}

/**
 * Canonical dataset output.
 *
 * **Example** (Make an empty canonical result)
 *
 * ```ts
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { CanonicalDatasetResult } from "@beep/semantic-web/services/canonicalization"
 *
 * const result = CanonicalDatasetResult.make({ canonicalText: "", dataset: makeDataset([]) })
 * result.canonicalText // => ""
 * ```
 *
 * @category models
 */
export class CanonicalDatasetResult extends S.Opaque<CanonicalDatasetResult, { readonly brand: unique symbol }>()(
  S.Struct({
    canonicalText: S.String,
    dataset: Dataset
  }).pipe(
    $I.annotate("CanonicalDatasetResult", {
      description: "Canonical dataset output.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "CanonicalDatasetResult",
        overview: "Canonical dataset output."
      })
    })
  )
) {}

export declare namespace CanonicalDatasetResult {
  /**
   * Wire shape of a {@link CanonicalDatasetResult}.
   *
   * @category models
   */
  export interface Encoded {
    readonly canonicalText: string
    readonly dataset: Dataset.Encoded
  }
}

/**
 * Dataset fingerprint output.
 *
 * **Details**
 *
 * `fingerprint` is the lowercase SHA-256 hex digest of `canonicalText`.
 *
 * **Example** (Decode a fingerprint)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { DatasetFingerprint } from "@beep/semantic-web/services/canonicalization"
 *
 * const result = DatasetFingerprint.decodeUnknownResult({
 *   canonicalText: "<s> <p> <o> .",
 *   fingerprint: "0000000000000000000000000000000000000000000000000000000000000000"
 * })
 * Result.isSuccess(result) // => true
 * ```
 *
 * @category models
 */
export class DatasetFingerprint extends S.Opaque<DatasetFingerprint, { readonly brand: unique symbol }>()(
  S.Struct({
    canonicalText: S.String,
    fingerprint: Sha256Hex
  }).pipe(
    $I.annotate("DatasetFingerprint", {
      description: "Dataset fingerprint output.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "DatasetFingerprint",
        overview: "Dataset fingerprint output."
      })
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(DatasetFingerprint)
}

export declare namespace DatasetFingerprint {
  /**
   * Wire shape of a {@link DatasetFingerprint}.
   *
   * @category models
   */
  export interface Encoded {
    readonly canonicalText: string
    readonly fingerprint: string
  }
}

/**
 * Canonicalization service contract shape: canonical text of a dataset, and its fingerprint.
 *
 * @category services
 */
export interface CanonicalizationServiceShape {
  readonly canonicalize: (
    request: CanonicalizeDatasetRequest
  ) => Effect.Effect<CanonicalDatasetResult, CanonicalizationError>
  readonly fingerprint: (request: FingerprintDatasetRequest) => Effect.Effect<DatasetFingerprint, CanonicalizationError>
}

/**
 * Canonicalization service tag: a driver provides it, a program asks for it.
 *
 * **Example** (Provide a stand-in service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import {
 *   CanonicalDatasetResult,
 *   CanonicalizationError,
 *   CanonicalizationService,
 *   CanonicalizeDatasetRequest
 * } from "@beep/semantic-web/services/canonicalization"
 * import type { CanonicalizationServiceShape } from "@beep/semantic-web/services/canonicalization"
 *
 * const canonicalize: CanonicalizationServiceShape["canonicalize"] = (request) =>
 *   Effect.succeed(CanonicalDatasetResult.make({ canonicalText: "", dataset: request.dataset }))
 * const fingerprint: CanonicalizationServiceShape["fingerprint"] = () =>
 *   Effect.fail(CanonicalizationError.make({ reason: "FingerprintFailure", message: "Not used." }))
 *
 * const request = CanonicalizeDatasetRequest.make({ dataset: makeDataset([]), algorithm: "rdfc-1.0" })
 * const program = CanonicalizationService.use((service) => service.canonicalize(request))
 *
 * const result = Effect.runSync(
 *   program.pipe(
 *     Effect.provideService(CanonicalizationService, CanonicalizationService.of({ canonicalize, fingerprint }))
 *   )
 * )
 * result.canonicalText // => ""
 * ```
 *
 * @category services
 */
export class CanonicalizationService extends Context.Service<CanonicalizationService, CanonicalizationServiceShape>()(
  $I.id("CanonicalizationService")
) {}
