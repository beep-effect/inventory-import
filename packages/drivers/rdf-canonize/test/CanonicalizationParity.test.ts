/**
 * The RDFC-1.0 port of `@beep/rdf` against `rdf-canonize` itself: for any small dataset over a few IRIs, blank nodes
 * and awkward literals, both refuse together or both write the same canonical N-Quads byte for byte, and the adapter
 * returns that text without its final newline.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { canonize } from "rdf-canonize"

import { CanonicalizationServiceLive } from "@beep/rdf-canonize/adapters/canonicalization"
import type { CanonicalForm } from "@beep/rdf/Canonical"
import { CanonicalWorkBound, canonicalize } from "@beep/rdf/Canonical"
import type { Dataset, GraphTerm, ObjectTerm, Quad, Subject } from "@beep/rdf/Rdf"
import {
  DefaultGraph,
  Literal,
  MakeQuadOptionsInput,
  makeBlankNode,
  makeDataset,
  makeLiteral,
  makeNamedNode,
  makeQuad,
  serializeQuad
} from "@beep/rdf/Rdf"
import type { CanonicalizationError } from "@beep/semantic-web/services/canonicalization"
import { CanonicalizationService, CanonicalizeDatasetRequest } from "@beep/semantic-web/services/canonicalization"

import { fcRuns } from "./support/fcRuns.ts"

const index = (size: number): Arbitrary.Arbitrary<number> =>
  Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: size - 1 })))

const pick =
  <A>(items: ReadonlyArray<A>) =>
  (at: number): A =>
    O.getOrThrow(A.get(items, at))

const iris = A.map(["s", "p", "q", "o", "g"], (name) => makeNamedNode(`https://example.test/${name}`))
const blanks = A.map(["x0", "x1", "x2", "x3"], (label) => makeBlankNode(label))
const literals: ReadonlyArray<Literal> = [
  makeLiteral("plain"),
  Literal.typed("1", "http://www.w3.org/2001/XMLSchema#integer"),
  // An RDF language tag with a variant subtag, as data the canonical form carries.
  Literal.langTagged("hello", "de-1996"),
  makeLiteral('tab\tquote"backslash\\'),
  makeLiteral("é中")
]
const defaultGraph = DefaultGraph.make({ termType: "DefaultGraph", value: "" })

const subjects: ReadonlyArray<Subject> = [...A.take(iris, 1), ...blanks]
const predicates = A.take(A.drop(iris, 1), 2)
const objects: ReadonlyArray<ObjectTerm> = [...A.drop(iris, 3), ...blanks, ...literals]
// The default graph twice, so about one quad in four lands in it.
const graphs: ReadonlyArray<GraphTerm> = [defaultGraph, defaultGraph, ...A.drop(iris, 4), ...blanks]

const quads = Arbitrary.all([
  index(subjects.length),
  index(predicates.length),
  index(objects.length),
  index(graphs.length)
]).pipe(
  Arbitrary.map(([subject, predicate, object, graph]): Quad =>
    makeQuad(
      pick(subjects)(subject),
      pick(predicates)(predicate),
      MakeQuadOptionsInput.make({ object: pick(objects)(object), graph: pick(graphs)(graph) })
    )
  )
)

const datasets = Arbitrary.array(quads, { maxLength: 12 }).pipe(Arbitrary.map((generated) => makeDataset(generated)))

// rdf-canonize reads the dataset as N-Quads text, so the oracle shares no term conversion with the adapter.
const oracle = (target: Dataset): Effect.Effect<Result.Result<string, string>> =>
  Effect.tryPromise({
    try: () =>
      canonize(target.quads.pipe(A.fromIterable, A.map(serializeQuad), A.join("\n")), {
        algorithm: "RDFC-1.0",
        inputFormat: "application/n-quads",
        maxDeepIterations: CanonicalWorkBound
      }),
    catch: (cause) => String(cause)
  }).pipe(Effect.result)

const agrees = Effect.fnUntraced(function* (parity: {
  readonly target: Dataset
  readonly form: CanonicalForm
  readonly expected: string
}): Effect.fn.Return<void, CanonicalizationError, CanonicalizationService> {
  expect(parity.form.nquads).toBe(parity.expected)
  const service = yield* CanonicalizationService
  const result = yield* service.canonicalize(
    CanonicalizeDatasetRequest.make({ algorithm: "rdfc-1.0", dataset: parity.target })
  )
  expect(result.canonicalText).toBe(Str.replace(/\n$/u, "")(parity.form.nquads))
  deepStrictEqual(result.dataset, parity.form.dataset)
})

it.layer(Layer.mergeAll(CanonicalizationServiceLive, Digest.layerWebCrypto), { timeout: "60 seconds" })(
  "the RDFC-1.0 port against rdf-canonize",
  (it) => {
    it.effect.prop(
      "agrees with rdf-canonize byte for byte, refusals included",
      [datasets],
      Effect.fnUntraced(function* ([target]: readonly [Dataset]): Effect.fn.Return<
        void,
        CanonicalizationError,
        CanonicalizationService | Digest.Digest
      > {
        const expected = yield* oracle(target)
        const actual = yield* Effect.result(canonicalize(target))
        deepStrictEqual(Result.isSuccess(actual), Result.isSuccess(expected))
        yield* Result.all([actual, expected]).pipe(
          Result.match({
            onFailure: () => Effect.void,
            onSuccess: ([form, text]) => agrees({ target, form, expected: text })
          })
        )
      }),
      { arbitrary: fcRuns(200) }
    )
  }
)
