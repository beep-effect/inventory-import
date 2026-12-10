import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Dataset, GraphTerm, ObjectTerm, Subject } from "@beep/rdf/Rdf"
import { BlankNode, Quad, makeDataset } from "@beep/rdf/Rdf"

const blankPool = ["x0", "x1", "x2", "x3"]

const poolIndex = Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })))

const poolLabel = (index: number): string => O.getOrElse(A.get(blankPool, index), () => "x0")

const blankWith = (value: string): BlankNode => BlankNode.make({ termType: "BlankNode", value })

const intoPoolSubject =
  (index: number) =>
  (term: Subject): Subject =>
    BlankNode.is(term) ? blankWith(poolLabel(index)) : term

const intoPoolObject =
  (index: number) =>
  (term: ObjectTerm): ObjectTerm =>
    BlankNode.is(term) ? blankWith(poolLabel(index)) : term

const intoPoolGraph =
  (index: number) =>
  (term: GraphTerm): GraphTerm =>
    BlankNode.is(term) ? blankWith(poolLabel(index)) : term

const pooledQuad = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(Quad), poolIndex, poolIndex, poolIndex]),
  ([quad, subject, object, graph]) =>
    Quad.make({
      subject: intoPoolSubject(subject)(quad.subject),
      predicate: quad.predicate,
      object: intoPoolObject(object)(quad.object),
      graph: intoPoolGraph(graph)(quad.graph)
    })
)

export const dataset: Arbitrary.Arbitrary<Dataset> = Arbitrary.map(
  Arbitrary.array(pooledQuad, { maxLength: 12 }),
  makeDataset
)

export const nonEmptyDataset: Arbitrary.Arbitrary<Dataset> = Arbitrary.map(
  Arbitrary.array(pooledQuad, { minLength: 1, maxLength: 12 }),
  makeDataset
)

const blankEdge = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(Quad), poolIndex, poolIndex]),
  ([quad, subject, object]) =>
    Quad.make({
      subject: blankWith(poolLabel(subject)),
      predicate: quad.predicate,
      object: blankWith(poolLabel(object)),
      graph: intoPoolGraph(subject)(quad.graph)
    })
)

export const datasetWithBlankEdge: Arbitrary.Arbitrary<Dataset> = Arbitrary.map(
  Arbitrary.all([blankEdge, Arbitrary.array(pooledQuad, { maxLength: 11 })]),
  ([edge, rest]) => makeDataset(A.prepend(rest, edge))
)

const renameLabel =
  (labels: HashMap.HashMap<string, string>) =>
  (value: string): string =>
    labels.pipe(
      HashMap.get(value),
      O.getOrElse(() => value)
    )

const relabelWith = (labels: HashMap.HashMap<string, string>) => {
  const rename = renameLabel(labels)
  const renameSubject = (term: Subject): Subject => (BlankNode.is(term) ? blankWith(rename(term.value)) : term)
  const renameObject = (term: ObjectTerm): ObjectTerm => (BlankNode.is(term) ? blankWith(rename(term.value)) : term)
  const renameGraph = (term: GraphTerm): GraphTerm => (BlankNode.is(term) ? blankWith(rename(term.value)) : term)
  return (target: Dataset): Dataset =>
    target.quads.pipe(
      A.fromIterable,
      A.map((quad) =>
        Quad.make({
          subject: renameSubject(quad.subject),
          predicate: quad.predicate,
          object: renameObject(quad.object),
          graph: renameGraph(quad.graph)
        })
      ),
      makeDataset
    )
}

const permutations = (items: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<string>> =>
  A.match(items, {
    onEmpty: () => [[]],
    onNonEmpty: () =>
      A.flatMap(items, (item, index) => A.map(permutations(A.remove(items, index)), (rest) => A.prepend(rest, item)))
  })

const poolPermutations = permutations(blankPool)

export const relabelledCase: Arbitrary.Arbitrary<{ readonly original: Dataset; readonly relabelled: Dataset }> =
  Arbitrary.flatMap(dataset, (original) =>
    Arbitrary.map(
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: poolPermutations.length - 1 }))),
      (choice) => {
        const target = O.getOrElse(A.get(poolPermutations, choice), () => blankPool)
        const labels = HashMap.fromIterable(A.zip(blankPool, target))
        return { original, relabelled: relabelWith(labels)(original) }
      }
    )
  )
