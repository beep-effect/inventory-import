/**
 * The adapter's guards: a blank-node clique that would make `rdfc-1.0` run past its work bound is refused as
 * `WorkLimitExceeded`, for canonical text and fingerprint alike, while `lexical-sort-v1` writes it, and what the
 * adapter returns keeps its wire shape through an encode and a decode.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CanonicalizationServiceLive } from "@beep/rdf-canonize/adapters/canonicalization"
import { CanonicalWorkBound } from "@beep/rdf/Canonical"
import {
  MakeQuadOptionsInput,
  Quad,
  makeBlankNode,
  makeDataset,
  makeLiteral,
  makeNamedNode,
  makeQuad
} from "@beep/rdf/Rdf"
import type { DatasetFingerprint } from "@beep/semantic-web/services/canonicalization"
import {
  CanonicalDatasetResult,
  CanonicalizationAlgorithm,
  CanonicalizationError,
  CanonicalizationService,
  CanonicalizeDatasetRequest,
  FingerprintDatasetRequest
} from "@beep/semantic-web/services/canonicalization"

import { fcRuns } from "./support/fcRuns.ts"
import { $T } from "./support/identity.ts"

class ResultCase extends S.Opaque<ResultCase, { readonly brand: unique symbol }>()(
  S.Struct({ result: CanonicalDatasetResult }).pipe(
    $T.annotate("ResultCase", { description: "One canonical dataset result, for its round trip through the wire." })
  )
) {
  static readonly encodeEffect = S.encodeEffect(ResultCase)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ResultCase)
}

const smallDatasets = Arbitrary.array(Arbitrary.schema(Quad), { maxLength: 3 }).pipe(
  Arbitrary.map((quads) => makeDataset(quads))
)

const resultCases = Arbitrary.all({ canonicalText: Arbitrary.schema(S.String), dataset: smallDatasets }).pipe(
  Arbitrary.map((fields) => ResultCase.make({ result: CanonicalDatasetResult.make(fields) }))
)

const requests = Arbitrary.all({
  algorithm: Arbitrary.schema(CanonicalizationAlgorithm),
  dataset: smallDatasets,
  workLimit: S.Int.check(S.isBetween({ minimum: 0, maximum: 64 })).pipe(S.Option, Arbitrary.schema)
}).pipe(Arbitrary.map((fields) => CanonicalizeDatasetRequest.make(fields)))

const roundTripsResult = Effect.fnUntraced(function* (value: ResultCase): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* ResultCase.encodeEffect(value)
  const reencoded = yield* ResultCase.decodeUnknownEffect(encoded).pipe(Effect.flatMap(ResultCase.encodeEffect))
  deepStrictEqual(reencoded, encoded)
})

const alice = makeNamedNode("https://example.com/people/alice")

const person = makeDataset([
  makeQuad(alice, makeNamedNode("https://schema.org/name"), makeLiteral("Alice")),
  makeQuad(
    alice,
    makeNamedNode("https://schema.org/knows"),
    MakeQuadOptionsInput.make({ object: makeNamedNode("https://example.com/people/bob") })
  )
])

const cliqueLabels = ["k0", "k1", "k2", "k3", "k4", "k5"]
const linked = makeNamedNode("https://example.test/p")

// Every label points at every other: six blank nodes no hash tells apart, 30 quads.
const clique = makeDataset(
  A.flatMap(cliqueLabels, (from) =>
    A.map(
      A.filter(cliqueLabels, (to) => to !== from),
      (to) => makeQuad(makeBlankNode(from), linked, makeBlankNode(to))
    )
  )
)

const refusedAtBound = CanonicalizationError.make({
  reason: "WorkLimitExceeded",
  message: `Semantic canonicalization exceeded its bound of ${CanonicalWorkBound} Hash N-Degree Quads calls.`
})

describe("the canonicalization adapter's guards", () => {
  it.layer(CanonicalizationServiceLive, { timeout: "30 seconds" })((it) => {
    it.effect(
      "refuses to canonicalize a blank-node clique past the bound, as a work-limit error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalDatasetResult, CanonicalizationService> {
        const service = yield* CanonicalizationService
        const failure = yield* Effect.flip(
          service.canonicalize(CanonicalizeDatasetRequest.make({ algorithm: "rdfc-1.0", dataset: clique }))
        )
        assertTrue(CanonicalizationError.equivalence(failure, refusedAtBound))
      })
    )

    it.effect(
      "refuses to fingerprint a blank-node clique past the bound",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, DatasetFingerprint, CanonicalizationService> {
        const service = yield* CanonicalizationService
        const failure = yield* Effect.flip(
          service.fingerprint(FingerprintDatasetRequest.make({ algorithm: "rdfc-1.0", dataset: clique }))
        )
        assertTrue(CanonicalizationError.equivalence(failure, refusedAtBound))
      })
    )

    it.effect(
      "writes the clique lexically, which needs no blank-node work",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationError, CanonicalizationService> {
        const service = yield* CanonicalizationService
        const result = yield* service.canonicalize(
          CanonicalizeDatasetRequest.make({ algorithm: "lexical-sort-v1", dataset: clique })
        )
        expect(Str.split("\n")(result.canonicalText)).toHaveLength(30)
      })
    )

    it.effect(
      "returns a lexical result that keeps its wire shape",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        CanonicalizationError | S.SchemaError,
        CanonicalizationService
      > {
        const service = yield* CanonicalizationService
        const encoded = yield* CanonicalizeDatasetRequest.encodeEffect(
          CanonicalizeDatasetRequest.make({ algorithm: "lexical-sort-v1", dataset: person })
        )
        const result = yield* Effect.fromResult(CanonicalizeDatasetRequest.decodeResult(encoded)).pipe(
          Effect.flatMap(service.canonicalize)
        )
        yield* roundTripsResult(ResultCase.make({ result }))
        expect(result.canonicalText).toContain("<https://example.com/people/alice>")
      })
    )

    it.effect.prop(
      "round-trips a schema-derived canonical result through its wire shape",
      [resultCases],
      Effect.fnUntraced(function* ([value]: readonly [ResultCase]): Effect.fn.Return<void, S.SchemaError> {
        yield* roundTripsResult(value)
      }),
      { arbitrary: fcRuns(5), timeout: 30000 }
    )

    it.effect.prop(
      "round-trips a schema-derived canonicalization request through its wire shape",
      [requests],
      Effect.fnUntraced(function* ([request]: readonly [CanonicalizeDatasetRequest]): Effect.fn.Return<
        void,
        S.SchemaError
      > {
        const encoded = yield* CanonicalizeDatasetRequest.encodeEffect(request)
        const reencoded = yield* Effect.fromResult(CanonicalizeDatasetRequest.decodeResult(encoded)).pipe(
          Effect.flatMap(CanonicalizeDatasetRequest.encodeEffect)
        )
        deepStrictEqual(reencoded, encoded)
      }),
      { arbitrary: fcRuns(5), timeout: 30000 }
    )
  })
})
