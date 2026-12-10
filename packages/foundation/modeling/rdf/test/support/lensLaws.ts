import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Num from "effect/Number"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import type * as Digest from "effect/crypto/Digest"

import type { CanonicalizationLimitExceeded } from "@beep/rdf/Canonical"
import { canonicalDigest } from "@beep/rdf/Canonical"
import type { Dataset } from "@beep/rdf/Rdf"
import { Quad, makeDataset, makeLiteral, makeNamedNode, serializeQuad } from "@beep/rdf/Rdf"

const extraPredicate = makeNamedNode("https://absent.example.test/extra")

const byLine: Order.Order<Quad> = Order.mapInput(Order.String, serializeQuad)

const withQuad =
  (added: Quad) =>
  (quads: ReadonlyArray<Quad>): Dataset =>
    makeDataset(A.append(quads, added))

const perturbations = (view: Dataset): ReadonlyArray<Dataset> => {
  const quads = view.quads.pipe(A.fromIterable, A.sort(byLine))
  return A.flatMap(quads, (quad) => [
    makeDataset(A.filter(quads, (kept) => kept !== quad)),
    withQuad(
      Quad.make({ subject: quad.subject, predicate: extraPredicate, object: makeLiteral("extra"), graph: quad.graph })
    )(quads),
    withQuad(
      Quad.make({ subject: quad.subject, predicate: quad.predicate, object: makeLiteral("second"), graph: quad.graph })
    )(quads)
  ])
}

export const checkPartialLens = Effect.fnUntraced(function* <S, Omitted, E, R>(options: {
  readonly lens: {
    readonly get: (source: S) => Effect.Effect<Dataset, E, R>
    readonly put: (omitted: Omitted) => (view: Dataset) => Effect.Effect<S, E, R>
    readonly omitted: (source: S) => Omitted
    readonly quotient: (pair: { readonly left: S; readonly right: S }) => boolean
  }
  readonly source: S
  readonly other: S
}): Effect.fn.Return<
  { readonly candidates: number; readonly accepted: number },
  E | CanonicalizationLimitExceeded,
  R | Digest.Digest
> {
  const { lens, source, other } = options
  const view = yield* lens.get(source)
  const again = yield* lens.get(source)
  expect(Eq.equals(view, again)).toBe(true)
  const viewDigest = yield* canonicalDigest(view)
  const againDigest = yield* canonicalDigest(again)
  expect(viewDigest).toBe(againDigest)

  const put = lens.put(lens.omitted(source))
  const restored = yield* put(view)
  expect(lens.quotient({ left: restored, right: source })).toBe(true)

  const otherView = yield* lens.get(other)
  const candidates = [view, otherView, ...perturbations(view)]
  const outcomes = yield* Effect.forEach(candidates, (candidate) => Effect.result(put(candidate)), { concurrency: 1 })
  const accepted = yield* Effect.forEach(
    A.zip(candidates, outcomes),
    ([candidate, outcome]) =>
      Result.match(outcome, {
        onFailure: () => Effect.succeed(0),
        onSuccess: (restoredValue) =>
          Effect.map(lens.get(restoredValue), (reprojected) => {
            expect(Eq.equals(reprojected, candidate)).toBe(true)
            return 1
          })
      }),
    { concurrency: 1 }
  )
  return { candidates: candidates.length, accepted: Num.sumAll(accepted) }
})
