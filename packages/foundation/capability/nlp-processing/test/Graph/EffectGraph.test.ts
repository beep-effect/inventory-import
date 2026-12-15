import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, notDeepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as EG from "@beep/nlp-processing/Graph/EffectGraph"

import { fcRuns } from "../support/fcRuns.ts"

const roundTrips = Effect.fnUntraced(function* <Schema extends S.Codec<unknown, unknown, never, never>>({
  schema,
  value
}: {
  readonly schema: Schema
  readonly value: Schema["Type"]
}): Effect.fn.Return<boolean, S.SchemaError> {
  const encoded = yield* S.encodeEffect(schema)(value)
  const decoded = yield* S.decodeUnknownEffect(schema)(encoded)
  return S.toEquivalence(schema)(decoded, value)
})

const firstRoot = <A>(graph: EG.EffectGraph<A>): Effect.Effect<EG.GraphNode<A>, Cause.NoSuchElementError> =>
  Effect.fromOption(A.head(EG.getRoots(graph)))

describe("EffectGraph construction", () => {
  it.effect.prop(
    "round-trips schema-derived node ids and metadata",
    { NodeId: Arbitrary.schema(EG.NodeId), NodeMetadata: Arbitrary.schema(EG.NodeMetadata) },
    Effect.fnUntraced(function* (values): Effect.fn.Return<void, S.SchemaError> {
      const idRoundTrips = yield* roundTrips({ schema: EG.NodeId, value: values.NodeId })
      const metadataRoundTrips = yield* roundTrips({ schema: EG.NodeMetadata, value: values.NodeMetadata })
      assertTrue(idRoundTrips, "EG.NodeId")
      assertTrue(metadataRoundTrips, "EG.NodeMetadata")
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "singleton has one root node",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const g = yield* EG.singleton("root")
      strictEqual(EG.size(g), 1)
      deepStrictEqual(
        A.map(EG.getRoots(g), (root) => root.data),
        ["root"]
      )
    })
  )

  it.effect(
    "addNode links a child under its parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const g0 = yield* EG.singleton("parent")
      const parent = yield* firstRoot(g0)
      const childNode = yield* EG.makeNode("child", { parentId: O.some(parent.id) })
      const g1 = EG.addNode(g0, childNode)
      strictEqual(EG.size(g1), 2)
      const children = EG.getChildren(g1, parent.id)
      deepStrictEqual(
        A.map(children, (child) => child.data),
        ["child"]
      )
      deepStrictEqual(
        A.map(children, (child) => child.metadata.depth),
        [1]
      )
    })
  )

  it.effect(
    "generates distinct node ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const a = yield* EG.makeNode("a", {})
      const b = yield* EG.makeNode("b", {})
      notDeepStrictEqual(a.id, b.id)
    })
  )
})

describe("Catamorphism", () => {
  it.effect(
    "counts nodes via a bottom-up fold (1 + sum of children)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | EG.NodeNotFoundError> {
      const g0 = yield* EG.singleton("root")
      const root = yield* firstRoot(g0)
      const c1 = yield* EG.makeNode("c1", { parentId: O.some(root.id) })
      const g1 = EG.addNode(g0, c1)
      const c2 = yield* EG.makeNode("c2", { parentId: O.some(root.id) })
      const g2 = EG.addNode(g1, c2)
      const gc = yield* EG.makeNode("gc", { parentId: O.some(c1.id) })
      const g3 = EG.addNode(g2, gc)
      const counts = yield* EG.cata<string, number>(g3, ({ children }) => 1 + Num.sumAll(children))
      deepStrictEqual(counts, [4])
    })
  )

  it.effect(
    "collects data bottom-up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | EG.NodeNotFoundError> {
      const g0 = yield* EG.singleton("root")
      const root = yield* firstRoot(g0)
      const c1 = yield* EG.makeNode("a", { parentId: O.some(root.id) })
      const g1 = EG.addNode(g0, c1)
      const collected = yield* EG.cata(
        g1,
        ({
          children,
          node
        }: {
          readonly node: EG.GraphNode<string>
          readonly children: ReadonlyArray<ReadonlyArray<string>>
        }): ReadonlyArray<string> => A.prepend(A.flatten(children), node.data)
      )
      deepStrictEqual(collected, [["root", "a"]])
    })
  )
})

describe("Anamorphism", () => {
  it.effect(
    "unfolds a bounded tree from a numeric seed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, EG.NodeNotFoundError> {
      const g = yield* EG.ana<string, number>(2, (n) => Effect.succeed([`n${n}`, n > 0 ? [n - 1] : []] as const))
      strictEqual(EG.size(g), 3)
      strictEqual(A.length(EG.getRoots(g)), 1)
    })
  )
})

describe("Functor map", () => {
  it.effect(
    "map preserves structure and transforms data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const g0 = yield* EG.singleton("root")
      const root = yield* firstRoot(g0)
      const c1 = yield* EG.makeNode("child", { parentId: O.some(root.id) })
      const g1 = EG.addNode(g0, c1)
      const mapped = EG.map(g1, (s) => `<${s}>`)
      strictEqual(EG.size(mapped), 2)
      const mappedRoot = yield* firstRoot(mapped)
      strictEqual(mappedRoot.data, "<root>")
      deepStrictEqual(
        A.map(EG.getChildren(mapped, mappedRoot.id), (child) => child.data),
        ["<child>"]
      )
    })
  )
})
