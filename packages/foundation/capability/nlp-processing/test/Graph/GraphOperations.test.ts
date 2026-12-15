/**
 * Graph operations: schema round-trips of the execution vocabulary, the operation constructors, the result cache, the
 * executor's strategies, caching, validation and cost estimates, and the standard catalog's operation terms.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as EG from "@beep/nlp-processing/Graph/EffectGraph"
import * as Catalog from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
import * as Errors from "@beep/nlp-processing/Graph/GraphOperations/Errors"
import * as Executor from "@beep/nlp-processing/Graph/GraphOperations/Executor"
import * as Operation from "@beep/nlp-processing/Graph/GraphOperations/Operation"
import * as ResultStore from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
import * as Types from "@beep/nlp-processing/Graph/GraphOperations/Types"
import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"

import { fcRuns } from "../support/fcRuns.ts"

const tokenizeTerm = TermIri.make(iri("operation:Tokenize"))
const trimTerm = TermIri.make(iri("operation:Trim"))

const decodeResultStoreStoredResult = S.decodeEffect(ResultStore.StoredResult)
const encodeResultStoreStoredResult = S.encodeEffect(ResultStore.StoredResult)
const isResultStoreAnyOperationResult = S.is(ResultStore.AnyOperationResult)
const isResultStoreStoredResult = S.is(ResultStore.StoredResult)

const assertSchemaRoundTrip = Effect.fn("assertSchemaRoundTrip")(function* <
  Schema extends S.Codec<unknown, unknown, never, never>
>(check: {
  readonly label: string
  readonly schema: Schema
  readonly value: Schema["Type"]
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeEffect(check.schema)(check.value)
  const decoded = yield* S.decodeUnknownEffect(check.schema)(encoded)
  expect(S.toEquivalence(check.schema)(decoded, check.value), check.label).toBe(true)
})

describe("ExecutionMetrics", () => {
  it.effect.prop(
    "round-trips schema-derived metrics through encode/decode",
    { ExecutionMetrics: Arbitrary.schema(Types.ExecutionMetrics) },
    (values) =>
      assertSchemaRoundTrip({
        label: "Types.ExecutionMetrics",
        schema: Types.ExecutionMetrics,
        value: values.ExecutionMetrics
      }),
    { arbitrary: fcRuns(50) }
  )
})

describe("OperationCost", () => {
  it.effect.prop(
    "round-trips schema-derived operation costs through encode/decode",
    { OperationCost: Arbitrary.schema(Types.OperationCost) },
    (values) =>
      assertSchemaRoundTrip({ label: "Types.OperationCost", schema: Types.OperationCost, value: values.OperationCost }),
    { arbitrary: fcRuns(50) }
  )

  it("scales a constant cost's time by a factor of 1", () => {
    const scaled = Types.OperationCost.scale(
      Types.ConstantOperationCost.make({ estimatedTime: Duration.millis(10), memoryCost: 0, tokenCost: 5 }),
      8
    )
    expect(scaled.tokenCost).toBe(40)
    expect(Duration.toMillis(scaled.estimatedTime)).toBe(10)
  })

  it("scales a linear cost's time linearly", () => {
    const scaled = Types.OperationCost.scale(
      Types.LinearOperationCost.make({ estimatedTime: Duration.millis(3), memoryCost: 0, tokenCost: 0 }),
      4
    )
    expect(Duration.toMillis(scaled.estimatedTime)).toBe(12)
  })
})

describe("ExecutionId", () => {
  it.effect.prop(
    "round-trips schema-derived ids through encode/decode",
    { ExecutionId: Arbitrary.schema(Types.ExecutionId) },
    (values) =>
      assertSchemaRoundTrip({ label: "Types.ExecutionId", schema: Types.ExecutionId, value: values.ExecutionId }),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "generates distinct ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const a = yield* Types.generateExecutionId
      const b = yield* Types.generateExecutionId
      expect(a).not.toBe(b)
    })
  )
})

describe("Operation constructors", () => {
  it.effect(
    "expand mints one child node per produced value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const op = Operation.expand({
        name: tokenizeTerm,
        f: (s: string) => Str.split("")(s)
      })
      const root = yield* EG.makeNode("ab", {})
      const children = yield* op.operation.run(root)
      expect(children.length).toBe(2)
      expect(A.map(children, (n) => n.data)).toEqual(["a", "b"])
      assertSome(
        pipe(
          A.head(children),
          O.flatMap((n) => n.parentId)
        ),
        root.id
      )
    })
  )

  it.effect(
    "transform produces a single mapped child",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const op = Operation.transform({ name: tokenizeTerm, f: (s: string) => s.length })
      const root = yield* EG.makeNode("hello", {})
      const children = yield* op.operation.run(root)
      expect(A.map(children, (n) => n.data)).toEqual([5])
    })
  )

  it.effect(
    "filter keeps or drops based on the predicate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const op = Operation.filter({ name: trimTerm, predicate: Str.isNonEmpty })
      const kept = yield* EG.makeNode("x", {})
      const keep = yield* op.operation.run(kept)
      const dropped = yield* EG.makeNode("", {})
      const drop = yield* op.operation.run(dropped)
      expect(keep.length).toBe(1)
      expect(drop.length).toBe(0)
    })
  )
})

describe("ResultStore", () => {
  const mkResultFixture = Effect.fnUntraced(function* (): Effect.fn.Return<{
    readonly key: ResultStore.ResultKey
    readonly result: Types.OperationResult<unknown, never>
  }> {
    const node = yield* EG.makeNode<unknown>("payload", {})
    const executionId = yield* Types.generateExecutionId
    const result = yield* Types.makeOperationResult(executionId, {
      errors: [],
      metrics: Types.ExecutionMetrics.empty(),
      newNodes: [node],
      originalGraph: O.none()
    })
    return {
      key: ResultStore.ResultKey.new(tokenizeTerm, node.id),
      result
    }
  })

  const mkResult = Effect.fnUntraced(function* (): Effect.fn.Return<ResultStore.AnyOperationResult> {
    const { result } = yield* mkResultFixture()
    return ResultStore.AnyOperationResult.make(result)
  })

  it.effect(
    "round-trips schema-backed cache entries with type-erased operation results",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { key, result } = yield* mkResultFixture()
      const stored = ResultStore.StoredResult.make({
        hits: S.Natural.make(0),
        key,
        result,
        timestamp: result.timestamp
      })
      const encoded = yield* encodeResultStoreStoredResult(stored)
      const decoded = yield* decodeResultStoreStoredResult(encoded)

      expect(isResultStoreStoredResult(decoded)).toBe(true)
      expect(isResultStoreAnyOperationResult(decoded.result)).toBe(true)
      expect(decoded.result.executionId).toBe(result.executionId)
    })
  )

  it.layer(ResultStore.ResultStoreTest)("stores and retrieves a result, incrementing hits", (it) => {
    it.effect(
      "stores and retrieves a result, incrementing hits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors.StorageError, ResultStore.ResultStore> {
        const store = yield* ResultStore.ResultStore
        expect((yield* store.stats).size).toBe(0)
        const key = ResultStore.ResultKey.new(tokenizeTerm, EG.NodeId.make("n1"))
        const result = yield* mkResult()
        const hadKey = yield* store.has(key)
        expect(hadKey).toBe(false)
        yield* store.store(key, result)
        const hasKey = yield* store.has(key)
        expect(hasKey).toBe(true)
        const got = yield* store.get(key)
        pipe(got, O.isSome, assertTrue)
        const stats = yield* store.stats
        expect(stats.size).toBe(1)
        expect(stats.totalHits).toBe(1)
      })
    )
  })

  it.layer(ResultStore.ResultStoreTest)("delete and clear remove entries", (it) => {
    it.effect(
      "delete and clear remove entries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors.StorageError, ResultStore.ResultStore> {
        const store = yield* ResultStore.ResultStore
        expect((yield* store.stats).size).toBe(0)
        const key = ResultStore.ResultKey.new(tokenizeTerm, EG.NodeId.make("n2"))
        const first = yield* mkResult()
        yield* store.store(key, first)
        yield* store.delete(key)
        const hasKey = yield* store.has(key)
        expect(hasKey).toBe(false)
        const other = ResultStore.ResultKey.new(tokenizeTerm, EG.NodeId.make("n3"))
        const second = yield* mkResult()
        yield* store.store(other, second)
        yield* store.clear
        expect((yield* store.stats).size).toBe(0)
      })
    )
  })
})

describe("GraphExecutor", () => {
  const upper = Operation.transform({ name: tokenizeTerm, f: (s: string) => Str.concat(s, "!") })
  const constantComplexity = Types.OperationCost.zero().complexity

  it.layer(Executor.GraphExecutorTest)("applies an operation to leaf nodes, producing new nodes", (it) => {
    it.effect(
      "applies an operation to leaf nodes, producing new nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const graph = yield* EG.singleton("hello")
        const executor = yield* Executor.GraphExecutor
        const result = yield* executor.execute(graph, upper)
        expect(A.map(result.newNodes, (n) => n.data)).toEqual(["hello!"])
        expect(result.errors.length).toBe(0)
        expect(result.metrics.nodesProcessed).toBe(1)
        expect(result.metrics.nodesCreated).toBe(1)
      })
    )
  })

  it.layer(Executor.GraphExecutorTest)(
    "clamps an over-large parallel concurrency and still applies the operation",
    (it) => {
      it.effect(
        "clamps an over-large parallel concurrency and still applies the operation",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          Errors.ExecutionError,
          Executor.GraphExecutor | ResultStore.ResultStore
        > {
          expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
          const graph = yield* EG.singleton("hello")
          const executor = yield* Executor.GraphExecutor
          const farAboveMaxConcurrency = 1_000
          const result = yield* executor.execute(graph, upper, {
            strategy: Types.ExecutionStrategy.Parallel(farAboveMaxConcurrency)
          })

          expect(A.map(result.newNodes, (n) => n.data)).toEqual(["hello!"])
          expect(result.errors.length).toBe(0)
        })
      )
    }
  )

  it.layer(Executor.GraphExecutorTest)("supports pipe-friendly dual service methods", (it) => {
    it.effect(
      "supports pipe-friendly dual service methods",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const graph = yield* EG.singleton("hello")
        const executor = yield* Executor.GraphExecutor

        const result = yield* pipe(graph, executor.execute(upper, { cache: false }))
        const validation = yield* pipe(graph, executor.validate(upper))
        const cost = yield* pipe(graph, executor.estimateCost(upper))

        expect(A.map(result.newNodes, (n) => n.data)).toEqual(["hello!"])
        expect(validation.valid).toBe(true)
        expect(cost.complexity).toBe(constantComplexity)
      })
    )
  })

  it.layer(Executor.GraphExecutorTest)("reports a cache miss then a cache hit for the same node", (it) => {
    it.effect(
      "reports a cache miss then a cache hit for the same node",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const graph = yield* EG.singleton("hi")
        const executor = yield* Executor.GraphExecutor
        const first = yield* executor.execute(graph, upper)
        const second = yield* executor.execute(graph, upper)
        expect(first.metrics.cacheMisses).toBe(1)
        expect(first.metrics.cacheHits).toBe(0)
        expect(second.metrics.cacheHits).toBe(1)
      })
    )
  })

  it.layer(Executor.GraphExecutorTest)("validate warns when there are no leaf nodes", (it) => {
    it.effect(
      "validate warns when there are no leaf nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const executor = yield* Executor.GraphExecutor
        const result = yield* executor.validate(EG.empty<string>(), upper)
        expect(result.valid).toBe(true)
        expect(result.warnings.length).toBeGreaterThan(0)
      })
    )
  })

  it.layer(Executor.GraphExecutorTest)("estimateCost scales by the number of leaf nodes", (it) => {
    it.effect(
      "estimateCost scales by the number of leaf nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const graph = yield* EG.singleton("x")
        const executor = yield* Executor.GraphExecutor
        const cost = yield* executor.estimateCost(graph, upper)
        expect(cost.complexity).toBe(constantComplexity)
        const priced = Operation.make({
          category: upper.category,
          estimateCost: () =>
            Effect.succeed(
              Types.LinearOperationCost.make({ estimatedTime: Duration.millis(3), memoryCost: 2, tokenCost: 5 })
            ),
          operation: upper.operation
        })
        const parent = yield* EG.makeNode("parent", {})
        const firstLeaf = yield* EG.makeNode("a", { parentId: O.some(parent.id) })
        const secondLeaf = yield* EG.makeNode("b", { parentId: O.some(parent.id) })
        const twoLeaves = EG.addNode(EG.addNode(EG.addNode(EG.empty<string>(), parent), firstLeaf), secondLeaf)
        const singleCost = yield* executor.estimateCost(graph, priced)
        const multipleCost = yield* executor.estimateCost(twoLeaves, priced)
        expect(EG.getChildren(twoLeaves, parent.id)).toHaveLength(2)
        expect(EG.getChildren(twoLeaves, firstLeaf.id)).toHaveLength(0)
        expect(EG.getChildren(twoLeaves, secondLeaf.id)).toHaveLength(0)
        expect(Duration.toMillis(singleCost.estimatedTime)).toBe(3)
        expect(singleCost.tokenCost).toBe(5)
        expect(Duration.toMillis(multipleCost.estimatedTime)).toBe(6)
        expect(multipleCost.tokenCost).toBe(10)
      })
    )
  })

  it.layer(Executor.GraphExecutorTest)("surfaces a per-node error without failing the run", (it) => {
    it.effect(
      "surfaces a per-node error without failing the run",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Errors.ExecutionError,
        Executor.GraphExecutor | ResultStore.ResultStore
      > {
        expect((yield* (yield* ResultStore.ResultStore).stats).size).toBe(0)
        const boom = Operation.make<string, string, never, Errors.OperationError>({
          category: Types.OperationCategory.Enum.Transformation,
          operation: {
            name: trimTerm,
            run: (node) =>
              Effect.fail(Errors.OperationError.make({ cause: "boom", nodeId: node.id, operationName: trimTerm }))
          }
        })
        const graph = yield* EG.singleton("x")
        const executor = yield* Executor.GraphExecutor
        const result = yield* executor.execute(graph, boom)
        expect(result.newNodes.length).toBe(0)
        expect(result.errors.length).toBe(1)
      })
    )
  })
})

describe("Catalog", () => {
  it("names every standard step by a distinct operation term", () => {
    const names = A.map(R.values(Catalog.StandardOperations), (step) => step.operation.name)
    expect(HashSet.size(HashSet.fromIterable(names))).toBe(A.length(names))
    expect(A.every(names, S.is(TermIri))).toBe(true)
  })
})
