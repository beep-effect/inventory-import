import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertSuccess, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { WebAnnotation } from "@beep/rdf/Adapters/WebAnnotation"
import { Dataset, Quad, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import { getSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"
import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
import * as CanonicalizationServiceModule from "@beep/semantic-web/services/canonicalization"
import {
  CanonicalizationAlgorithm,
  CanonicalizeDatasetRequest,
  FingerprintDatasetRequest
} from "@beep/semantic-web/services/canonicalization"
import * as ShaclValidationServiceModule from "@beep/semantic-web/services/shacl-validation"
import {
  ShaclNodeShape,
  ShaclPropertyShape,
  ShaclSeverity,
  ShaclValidationRequest,
  ShaclValidationViolation
} from "@beep/semantic-web/services/shacl-validation"
import type { SparqlQueryResult } from "@beep/semantic-web/services/sparql-query"
import * as SparqlQueryServiceModule from "@beep/semantic-web/services/sparql-query"
import {
  SparqlQueryRequest,
  SparqlQueryService,
  UnsupportedSparqlQueryServiceLive
} from "@beep/semantic-web/services/sparql-query"

import { fcRuns } from "./support/fcRuns.ts"
import { $T } from "./support/identity.ts"

class DatasetCase extends S.Opaque<DatasetCase, { readonly brand: unique symbol }>()(
  S.Struct({ dataset: Dataset }).pipe(
    $T.annotate("DatasetCase", { description: "One RDF dataset, for its round trip through the boundary codec." })
  )
) {
  static readonly decodeResult = S.decodeResult(DatasetCase)
  static readonly encodeResult = S.encodeResult(DatasetCase)
}

class AnnotationCase extends S.Opaque<AnnotationCase, { readonly brand: unique symbol }>()(
  S.Struct({ annotation: WebAnnotation }).pipe(
    $T.annotate("AnnotationCase", { description: "One Web Annotation, read at the seam the contracts share." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(AnnotationCase)
}

const dataset = makeDataset([
  makeQuad(
    makeNamedNode("https://example.com/people/alice"),
    makeNamedNode("https://schema.org/name"),
    makeLiteral("Alice")
  ),
  makeQuad(makeNamedNode("https://example.com/people/alice"), RDF_TYPE, makeNamedNode("https://schema.org/Person"))
])

const DatasetArbitrary = Arbitrary.schema(S.Array(Quad).check(S.isMaxLength(3))).pipe(Arbitrary.map(makeDataset))
const DatasetCaseArbitrary = DatasetArbitrary.pipe(
  Arbitrary.map((generated) => DatasetCase.make({ dataset: generated }))
)
const requestFields = {
  dataset: DatasetArbitrary,
  algorithm: Arbitrary.schema(CanonicalizationAlgorithm),
  workLimit: Arbitrary.schema(S.Natural.pipe(S.Option))
}
const CanonicalizeDatasetRequestArbitrary = Arbitrary.all(requestFields).pipe(
  Arbitrary.map((fields) => CanonicalizeDatasetRequest.make(fields))
)
const FingerprintDatasetRequestArbitrary = Arbitrary.all(requestFields).pipe(
  Arbitrary.map((fields) => FingerprintDatasetRequest.make(fields))
)

describe("Services and Surface", () => {
  it.effect(
    "publishes a canonical arbitrary for SHACL severity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const samples = yield* Arbitrary.sampleEffect(Arbitrary.schema(ShaclSeverity), { count: 20, seed: 0x5eed })
      assertTrue(A.every(samples, ShaclSeverity.is))
    })
  )

  it("models validation findings as a severity tagged union", () => {
    const finding = ShaclValidationViolation.cases.Warning.make({
      focusNode: "https://example.com/people/alice",
      message: "A name is recommended.",
      path: makeNamedNode("https://schema.org/name")
    })

    assertTrue(ShaclValidationViolation.guards.Warning(finding))
    assertFalse(ShaclValidationViolation.guards.Violation(finding))
  })

  it("keeps the service modules' surface curated to the service contracts", () => {
    const surface = pipe(
      [CanonicalizationServiceModule, ShaclValidationServiceModule, SparqlQueryServiceModule],
      A.flatMap((contract) => Struct.keys(contract)),
      A.sort(Order.String)
    )
    expect(surface).toEqual(
      expect.arrayContaining(["CanonicalizationService", "ShaclValidationService", "SparqlQueryService"])
    )
    expect(surface, "model families live in @beep/rdf; the legacy re-exports must not return").not.toEqual(
      expect.arrayContaining(["IRI"])
    )
    expect(surface).not.toEqual(expect.arrayContaining(["Dataset"]))
    expect(surface).not.toEqual(expect.arrayContaining(["ProvBundle"]))
  })

  it("audits semantic schema metadata coverage for the service contract families", () => {
    const auditModules: ReadonlyArray<{
      readonly exclude: ReadonlyArray<string>
      readonly exports: R.ReadonlyRecord<string, unknown>
      readonly name: string
    }> = [
      {
        exclude: ["CanonicalizationAlgorithm"],
        exports: CanonicalizationServiceModule,
        name: "services/canonicalization"
      },
      {
        exclude: ["ShaclSeverity"],
        exports: ShaclValidationServiceModule,
        name: "services/shacl-validation"
      }
    ]

    for (const moduleAudit of auditModules) {
      const schemaEntries = pipe(
        R.toEntries(moduleAudit.exports),
        A.filter(
          (entry): entry is [string, S.Top] =>
            /^[A-Z]/.test(entry[0]) && S.isSchema(entry[1]) && !pipe(moduleAudit.exclude, A.contains(entry[0]))
        )
      )

      assertTrue(A.isReadonlyArrayNonEmpty(schemaEntries), moduleAudit.name)

      for (const [name, schema] of schemaEntries) {
        deepStrictEqual(
          pipe(
            getSemanticSchemaMetadata(schema),
            O.map((metadata) => metadata.canonicalName)
          ),
          O.some(name),
          `${moduleAudit.name}.${name}`
        )
      }
    }
  })

  it.prop(
    "round-trips schema-derived RDF datasets and canonicalization DTOs through boundary encoders",
    [DatasetCaseArbitrary, CanonicalizeDatasetRequestArbitrary, FingerprintDatasetRequestArbitrary],
    ([generatedDataset, canonicalizeRequest, fingerprintRequest]) => {
      const encodedDataset = DatasetCase.encodeResult(generatedDataset)
      const encodedCanonicalizeRequest = CanonicalizeDatasetRequest.encodeResult(canonicalizeRequest)
      const encodedFingerprintRequest = FingerprintDatasetRequest.encodeResult(fingerprintRequest)

      assertSuccess(
        pipe(encodedDataset, Result.flatMap(DatasetCase.decodeResult), Result.flatMap(DatasetCase.encodeResult)),
        Result.getOrThrow(encodedDataset)
      )
      assertSuccess(
        pipe(
          encodedCanonicalizeRequest,
          Result.flatMap(CanonicalizeDatasetRequest.decodeResult),
          Result.flatMap(CanonicalizeDatasetRequest.encodeResult)
        ),
        Result.getOrThrow(encodedCanonicalizeRequest)
      )
      assertSuccess(
        pipe(
          encodedFingerprintRequest,
          Result.flatMap(FingerprintDatasetRequest.decodeResult),
          Result.flatMap(FingerprintDatasetRequest.encodeResult)
        ),
        Result.getOrThrow(encodedFingerprintRequest)
      )

      return true
    },
    { arbitrary: fcRuns(5) }
  )

  it.effect(
    "keeps optional service control fields absent in encoded wire shapes when omitted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const emptyDataset = makeDataset([])
      const namedNode = makeNamedNode("https://schema.org/name")

      const encodedCanonicalizeRequest = yield* CanonicalizeDatasetRequest.encodeEffect(
        CanonicalizeDatasetRequest.make({
          algorithm: "rdfc-1.0",
          dataset: emptyDataset
        })
      )
      const encodedFingerprintRequest = yield* FingerprintDatasetRequest.encodeEffect(
        FingerprintDatasetRequest.make({
          algorithm: "rdfc-1.0",
          dataset: emptyDataset
        })
      )
      const encodedPropertyShape = yield* ShaclPropertyShape.encodeEffect(
        ShaclPropertyShape.make({
          path: namedNode
        })
      )
      const encodedNodeShape = yield* ShaclNodeShape.encodeEffect(
        ShaclNodeShape.make({
          properties: []
        })
      )
      const encodedValidationRequest = yield* ShaclValidationRequest.encodeEffect(
        ShaclValidationRequest.make({
          dataset: emptyDataset,
          shapes: []
        })
      )
      const encodedSparqlRequest = yield* SparqlQueryRequest.encodeEffect(
        SparqlQueryRequest.make({
          dataset: emptyDataset,
          profile: "Ask",
          query: "ASK { ?s ?p ?o }"
        })
      )

      expect(encodedCanonicalizeRequest).not.toHaveProperty("workLimit")
      expect(encodedFingerprintRequest).not.toHaveProperty("workLimit")
      expect(encodedPropertyShape).not.toHaveProperty("minCount")
      expect(encodedPropertyShape).not.toHaveProperty("maxCount")
      expect(encodedPropertyShape).not.toHaveProperty("datatype")
      expect(encodedPropertyShape).not.toHaveProperty("class")
      expect(encodedPropertyShape).not.toHaveProperty("hasValue")
      expect(encodedNodeShape).not.toHaveProperty("id")
      expect(encodedNodeShape).not.toHaveProperty("targetNode")
      expect(encodedNodeShape).not.toHaveProperty("targetClass")
      expect(encodedValidationRequest).not.toHaveProperty("maxResults")
      expect(encodedValidationRequest).not.toHaveProperty("shapesDataset")
      expect(encodedSparqlRequest).not.toHaveProperty("timeoutMs")
    })
  )

  it.layer(UnsupportedSparqlQueryServiceLive, { timeout: "10 seconds" })("with canonical service layers", (it) => {
    it.effect(
      "exposes the unsupported SPARQL fallback and the web-annotation seam DTOs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SparqlQueryResult, SparqlQueryService> {
        const service = yield* SparqlQueryService
        const encodedSparqlQueryRequest = yield* SparqlQueryRequest.encodeEffect(
          SparqlQueryRequest.make({
            dataset,
            profile: "Select",
            query: "SELECT * WHERE { ?s ?p ?o }"
          })
        )
        const decodedSparqlQueryRequest = yield* SparqlQueryRequest.decodeEffect(encodedSparqlQueryRequest)
        const error = yield* service.execute(decodedSparqlQueryRequest).pipe(Effect.flip)

        expect(error.message).toBe("No SPARQL engine is wired into the v1 semantic-web package.")

        const { annotation } = yield* AnnotationCase.decodeUnknownEffect({
          annotation: {
            id: "https://example.com/annotations/1",
            target: {
              selector: {
                exact: "Alice",
                type: "TextQuoteSelector"
              },
              source: "https://example.com/documents/1"
            },
            type: "Annotation"
          }
        })

        expect(annotation.type).toBe("Annotation")
        deepStrictEqual(
          pipe(
            annotation.target.selector,
            A.map((selector) => selector.type)
          ),
          ["TextQuoteSelector"]
        )
      })
    )
  })
})
