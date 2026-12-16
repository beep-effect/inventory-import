/// <reference path="../../types/rdfCanonize.d.ts" />
/**
 * The canonicalization service of `@beep/semantic-web`, answered locally: `rdfc-1.0` relabels blank nodes with the
 * RDFC-1.0 algorithm of `@beep/rdf`, and `lexical-sort-v1` sorts the quads and writes them as N-Quads with
 * `rdf-canonize`. A fingerprint is the SHA-256 of the canonical text, so two datasets equal up to blank-node labels
 * share one under `rdfc-1.0`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { CanonizeGraph, CanonizeNamedNode, CanonizeObject, CanonizeQuad, CanonizeSubject } from "rdf-canonize"
import { NQuads } from "rdf-canonize"

import type { CanonicalizationLimitExceeded } from "@beep/rdf/Canonical"
import { canonicalize as canonicalForm } from "@beep/rdf/Canonical"
import type { Dataset, Quad } from "@beep/rdf/Rdf"
import { GraphTerm, Literal, ObjectTerm, Subject, makeDataset, serializeQuad } from "@beep/rdf/Rdf"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Sha256Hex } from "@beep/schema/Sha256"
import type {
  CanonicalizationServiceShape,
  CanonicalizeDatasetRequest,
  FingerprintDatasetRequest
} from "@beep/semantic-web/services/canonicalization"
import {
  CanonicalDatasetResult,
  CanonicalizationAlgorithm,
  CanonicalizationError,
  CanonicalizationService,
  DatasetFingerprint
} from "@beep/semantic-web/services/canonicalization"

import { $I } from "../internal/identity.ts"

type DatasetRequest = CanonicalizeDatasetRequest | FingerprintDatasetRequest

const FingerprintHex = Sha256Hex.pipe(
  $I.annotate("FingerprintHex", {
    description: "The SHA-256 hex digest of a dataset's canonical text."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const encoder = new TextEncoder()

// N-Quads text ends each line with a newline; the canonical text the contract returns has none after its last line.
const trimTrailing = Str.replace(/\s+$/u, "")

const toCanonizeSubject = (subject: Subject): CanonizeSubject =>
  Subject.match(subject, {
    NamedNode: (value): CanonizeSubject => ({ termType: "NamedNode", value: value.value }),
    BlankNode: (value): CanonizeSubject => ({ termType: "BlankNode", value: value.value })
  })

const toCanonizeLiteral = (literal: Literal): CanonizeObject => {
  const datatype: CanonizeNamedNode = { termType: "NamedNode", value: Literal.datatypeOf(literal).value }
  return O.match(Literal.languageOf(literal), {
    onNone: (): CanonizeObject => ({ termType: "Literal", value: literal.value, datatype }),
    onSome: (language): CanonizeObject => ({ termType: "Literal", value: literal.value, datatype, language })
  })
}

const toCanonizeObject = (object: ObjectTerm): CanonizeObject =>
  ObjectTerm.match(object, {
    NamedNode: (value): CanonizeObject => ({ termType: "NamedNode", value: value.value }),
    BlankNode: (value): CanonizeObject => ({ termType: "BlankNode", value: value.value }),
    Literal: toCanonizeLiteral
  })

const toCanonizeGraph = (graph: GraphTerm): CanonizeGraph =>
  GraphTerm.match(graph, {
    NamedNode: (value): CanonizeGraph => ({ termType: "NamedNode", value: value.value }),
    BlankNode: (value): CanonizeGraph => ({ termType: "BlankNode", value: value.value }),
    DefaultGraph: (): CanonizeGraph => ({ termType: "DefaultGraph", value: "" })
  })

const toCanonizeQuad = (quad: Quad): CanonizeQuad => ({
  subject: toCanonizeSubject(quad.subject),
  predicate: { termType: "NamedNode", value: quad.predicate.value },
  object: toCanonizeObject(quad.object),
  graph: toCanonizeGraph(quad.graph)
})

const byQuadLine: Order.Order<Quad> = Order.mapInput(Order.String, serializeQuad)

const lexicalResult = (dataset: Dataset): CanonicalDatasetResult => {
  const sorted = dataset.quads.pipe(A.sort(byQuadLine))
  const written = NQuads.serialize(A.map(sorted, toCanonizeQuad))
  return CanonicalDatasetResult.make({ canonicalText: trimTrailing(written), dataset: makeDataset(sorted) })
}

const refusedAtBound = (refusal: CanonicalizationLimitExceeded): CanonicalizationError =>
  CanonicalizationError.make({
    reason: "WorkLimitExceeded",
    message: `Semantic canonicalization exceeded its bound of ${refusal.limit} Hash N-Degree Quads calls.`
  })

const semanticResult = (
  dataset: Dataset
): Effect.Effect<CanonicalDatasetResult, CanonicalizationError, Digest.Digest> =>
  canonicalForm(dataset).pipe(
    Effect.mapBoth({
      onFailure: refusedAtBound,
      onSuccess: (form) =>
        CanonicalDatasetResult.make({ canonicalText: trimTrailing(form.nquads), dataset: form.dataset })
    })
  )

const canonicalDataset = (
  request: DatasetRequest
): Effect.Effect<CanonicalDatasetResult, CanonicalizationError, Digest.Digest> =>
  CanonicalizationAlgorithm.match(request.algorithm, {
    "rdfc-1.0": () => semanticResult(request.dataset),
    "lexical-sort-v1": () => Effect.succeed(lexicalResult(request.dataset))
  })

const withinWorkLimit = (request: DatasetRequest): Effect.Effect<void, CanonicalizationError> => {
  const quadCount = HashSet.size(request.dataset.quads)
  return pipe(
    request.workLimit,
    O.filter((limit) => quadCount > limit),
    O.match({
      onNone: () => Effect.void,
      onSome: (limit) =>
        Effect.fail(
          CanonicalizationError.make({
            reason: "WorkLimitExceeded",
            message: `Dataset contains ${quadCount} quads, exceeding the work limit of ${limit}.`
          })
        )
    })
  )
}

const fingerprintRefused = (): CanonicalizationError =>
  CanonicalizationError.make({
    reason: "FingerprintFailure",
    message: "Failed to decode SHA-256 dataset fingerprint."
  })

/**
 * The canonicalization service, answered in process.
 *
 * **When to use**
 *
 * Where a program asks for `CanonicalizationService` to compare datasets or name one by a stable fingerprint.
 *
 * **Details**
 *
 * `rdfc-1.0` is the graph-safe algorithm: two datasets equal up to a renaming of blank nodes get the same canonical
 * text and fingerprint. `lexical-sort-v1` only sorts the quads, so it is cheap and does no blank-node work, but two
 * labellings of one graph differ under it. A request's `workLimit` refuses a dataset with more quads than it allows,
 * and `rdfc-1.0` refuses a dataset whose blank nodes need more Hash N-Degree Quads calls than `@beep/rdf` allows;
 * both fail with `WorkLimitExceeded`. The layer brings its own Web Crypto SHA-256.
 *
 * **Example** (Fingerprint a dataset)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { CanonicalizationServiceLive } from "@beep/rdf-canonize/adapters/canonicalization"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import {
 *   CanonicalizationService,
 *   FingerprintDatasetRequest
 * } from "@beep/semantic-web/services/canonicalization"
 *
 * const request = FingerprintDatasetRequest.make({ algorithm: "rdfc-1.0", dataset: makeDataset([]) })
 * const program = CanonicalizationService.use((service) => service.fingerprint(request))
 * Effect.isEffect(program) // => true
 * // The application provides the layer once, where it runs the program.
 * Layer.isLayer(CanonicalizationServiceLive) // => true
 * ```
 *
 * @category layers
 */
export const CanonicalizationServiceLive: Layer.Layer<CanonicalizationService> = Layer.effect(
  CanonicalizationService,
  Effect.gen(function* () {
    const digest = yield* Digest.Digest
    const canonical = (request: DatasetRequest): Effect.Effect<CanonicalDatasetResult, CanonicalizationError> =>
      withinWorkLimit(request).pipe(
        Effect.flatMap(() => canonicalDataset(request)),
        Effect.provideService(Digest.Digest, digest)
      )

    const canonicalize: CanonicalizationServiceShape["canonicalize"] = Effect.fn(
      "CanonicalizationService.canonicalize"
    )(function* (request: CanonicalizeDatasetRequest): Effect.fn.Return<CanonicalDatasetResult, CanonicalizationError> {
      return yield* canonical(request)
    })

    const fingerprint: CanonicalizationServiceShape["fingerprint"] = Effect.fn("CanonicalizationService.fingerprint")(
      function* (request: FingerprintDatasetRequest): Effect.fn.Return<DatasetFingerprint, CanonicalizationError> {
        const result = yield* canonical(request)
        const bytes = encoder.encode(result.canonicalText)
        const hex = yield* digest.digestHex(Digest.sha256, bytes)
        const decoded = yield* FingerprintHex.decodeEffect(hex).pipe(Effect.mapError(fingerprintRefused))
        return DatasetFingerprint.make({ canonicalText: result.canonicalText, fingerprint: decoded })
      }
    )

    return CanonicalizationService.of({ canonicalize, fingerprint })
  })
).pipe(Layer.provide(Digest.layerWebCrypto))
