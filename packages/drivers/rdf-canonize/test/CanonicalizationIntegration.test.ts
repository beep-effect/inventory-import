/**
 * The canonicalization adapter end to end: a request read off the wire canonicalizes and fingerprints to the same
 * text, the fingerprint is a SHA-256 hex digest, and two datasets equal up to blank-node labels, or up to quad order,
 * share one fingerprint under `rdfc-1.0`.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CanonicalizationServiceLive } from "@beep/rdf-canonize/adapters/canonicalization"
import type { Dataset } from "@beep/rdf/Rdf"
import { Quad, makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
import type { CanonicalizationError } from "@beep/semantic-web/services/canonicalization"
import {
  CanonicalizationService,
  CanonicalizeDatasetRequest,
  FingerprintDatasetRequest
} from "@beep/semantic-web/services/canonicalization"

import { fcRuns } from "./support/fcRuns.ts"

const alice = makeNamedNode("https://example.com/people/alice")
const schemaName = makeNamedNode("https://schema.org/name")
const knows = makeNamedNode("https://schema.org/knows")

const person = makeDataset([
  makeQuad(alice, schemaName, makeLiteral("Alice")),
  makeQuad(alice, RDF_TYPE, makeNamedNode("https://schema.org/Person"))
])

const friends = (labels: { readonly first: string; readonly second: string }): Dataset =>
  makeDataset([
    makeQuad(makeBlankNode(labels.first), knows, makeBlankNode(labels.second)),
    makeQuad(makeBlankNode(labels.first), schemaName, makeLiteral("Alice")),
    makeQuad(makeBlankNode(labels.second), schemaName, makeLiteral("Bob"))
  ])

const semanticFingerprint = (dataset: Dataset) =>
  CanonicalizationService.use((service) =>
    service.fingerprint(FingerprintDatasetRequest.make({ algorithm: "rdfc-1.0", dataset }))
  )

const smallDatasets = Arbitrary.schema(S.Array(Quad).check(S.isMaxLength(3))).pipe(
  Arbitrary.map((quads) => makeDataset(quads))
)

it.layer(CanonicalizationServiceLive, { timeout: "10 seconds" })("the canonicalization adapter", (it) => {
  it.effect.prop(
    "gives a schema-derived dataset the same fingerprint whatever the order of its quads",
    [smallDatasets],
    Effect.fnUntraced(function* ([generated]: readonly [Dataset]): Effect.fn.Return<
      void,
      CanonicalizationError,
      CanonicalizationService
    > {
      const forward = yield* semanticFingerprint(generated)
      const backward = yield* generated.quads.pipe(A.fromIterable, A.reverse, makeDataset, semanticFingerprint)
      deepStrictEqual(backward, forward)
    }),
    { arbitrary: fcRuns(5) }
  )

  it.effect(
    "canonicalizes and fingerprints a request read off the wire to the same text",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CanonicalizationError | S.SchemaError,
      CanonicalizationService
    > {
      const service = yield* CanonicalizationService
      const encoded = yield* CanonicalizeDatasetRequest.encodeEffect(
        CanonicalizeDatasetRequest.make({ algorithm: "rdfc-1.0", dataset: person })
      )
      const canonicalized = yield* Effect.fromResult(CanonicalizeDatasetRequest.decodeResult(encoded)).pipe(
        Effect.flatMap(service.canonicalize)
      )
      const fingerprinted = yield* Effect.fromResult(FingerprintDatasetRequest.decodeResult(encoded)).pipe(
        Effect.flatMap(service.fingerprint)
      )

      expect(Str.split("\n")(canonicalized.canonicalText)).toHaveLength(2)
      expect(fingerprinted.fingerprint).toMatch(/^[0-9a-f]{64}$/)
      expect(fingerprinted.canonicalText).toBe(canonicalized.canonicalText)
    })
  )

  it.effect(
    "gives two datasets equal up to blank-node labels one fingerprint",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationError, CanonicalizationService> {
      const [ab, xy] = yield* Effect.all(
        [
          semanticFingerprint(friends({ first: "a", second: "b" })),
          semanticFingerprint(friends({ first: "x", second: "y" }))
        ],
        { concurrency: "unbounded" }
      )
      expect(xy.fingerprint).toBe(ab.fingerprint)
      expect(xy.canonicalText).toBe(ab.canonicalText)
    })
  )
})
