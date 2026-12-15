/**
 * The graph-operation execution engine: applies a graph operation to every leaf node of an effect graph.
 *
 * **Details**
 *
 * The executor collects the new nodes, per-node errors and aggregated execution metrics, with optional result
 * caching through the result store. Sequential and parallel strategies are implemented; batch and streaming fall back
 * to sequential. Results are type-erased to `AnyOperationResult`, so caching round-trips without assertions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import * as Obs from "../../internal/observability.ts"
import type { EffectGraph, GraphNode } from "../EffectGraph.ts"
import { getChildren, toArray } from "../EffectGraph.ts"
import { ExecutionError, TimeoutError } from "./Errors.schema.ts"
import type { GraphOperation } from "./Operation.ts"
import * as ResultStore from "./ResultStore.ts"
import * as Types from "./Types.ts"

interface Application {
  readonly errors: ReadonlyArray<unknown>
  readonly fromCache: boolean
  readonly newNodes: ReadonlyArray<GraphNode<unknown>>
}

interface ExecutionFold {
  readonly errors: ReadonlyArray<unknown>
  readonly metrics: Types.ExecutionMetrics
  readonly newNodes: ReadonlyArray<GraphNode<unknown>>
}

/**
 * Structural service contract for applying operations to graph leaves.
 *
 * **Details**
 *
 * `execute` samples the current leaf set, applies the operation to those leaves, and returns a type-erased result
 * because cached values may come from different concrete operations. Operation failures are collected in the
 * result's `errors` array, and storage failures surface through the `ExecutionError` channel.
 *
 * @category services
 */
export interface GraphExecutorShape {
  /**
   * Estimate what applying an operation to every leaf of a graph costs: one leaf's estimate scaled by the leaf count.
   */
  readonly estimateCost: {
    /**
     * Data-last: the operation first, the graph applied last.
     *
     * **Example** (Estimate a trim in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.estimateCost(trim)(graph)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).memoryCost
     * // => 0
     * ```
     */
    <A, B, R, E>(operation: GraphOperation<A, B, R, E>): (self: EffectGraph<A>) => Effect.Effect<Types.OperationCost>
    /**
     * Data-first: the graph, then the operation.
     *
     * **Example** (Estimate a trim over one leaf)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.estimateCost(graph, trim)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).memoryCost
     * // => 0
     * ```
     */
    <A, B, R, E>(self: EffectGraph<A>, operation: GraphOperation<A, B, R, E>): Effect.Effect<Types.OperationCost>
  }
  /**
   * Apply an operation to every leaf of a graph and collect the new nodes, the per-leaf errors and the metrics.
   */
  readonly execute: {
    /**
     * Data-last: the operation and options first, the graph applied last.
     *
     * **Example** (Trim every leaf in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.execute(trim, {})(graph)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).newNodes[0]?.data
     * // => "hi"
     * ```
     */
    <A, B, R, E>(
      operation: GraphOperation<A, B, R, E>,
      options?: (typeof Types.ExecutionOptions)["~type.make.in"]
    ): (
      self: EffectGraph<A>
    ) => Effect.Effect<Types.OperationResult<unknown, unknown>, ExecutionError, R | ResultStore.ResultStore>
    /**
     * Data-first: the graph, then the operation and options.
     *
     * **Example** (Trim every leaf)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.execute(graph, trim, {})))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).newNodes.length
     * // => 1
     * ```
     */
    <A, B, R, E>(
      self: EffectGraph<A>,
      operation: GraphOperation<A, B, R, E>,
      options?: (typeof Types.ExecutionOptions)["~type.make.in"]
    ): Effect.Effect<Types.OperationResult<unknown, unknown>, ExecutionError, R | ResultStore.ResultStore>
  }
  /**
   * Check that an operation can be applied to every leaf of a graph; a graph with no leaves passes with a warning.
   */
  readonly validate: {
    /**
     * Data-last: the operation first, the graph applied last.
     *
     * **Example** (Validate a trim in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.validate(trim)(graph)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).valid
     * // => true
     * ```
     */
    <A, B, R, E>(operation: GraphOperation<A, B, R, E>): (self: EffectGraph<A>) => Effect.Effect<Types.ValidationResult>
    /**
     * Data-first: the graph, then the operation.
     *
     * **Example** (Validate a trim over one leaf)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { singleton } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
     * import {
     *   GraphExecutor,
     *   GraphExecutorTest,
     *   type GraphExecutorShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
     *
     * const program = GraphExecutor.use((executor: GraphExecutorShape) =>
     *   singleton(" hi ").pipe(Effect.flatMap((graph) => executor.validate(graph, trim)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(GraphExecutorTest))).errors.length
     * // => 0
     * ```
     */
    <A, B, R, E>(self: EffectGraph<A>, operation: GraphOperation<A, B, R, E>): Effect.Effect<Types.ValidationResult>
  }
}

/**
 * Service tag for the graph-operation execution engine.
 *
 * **Details**
 *
 * Provide this service together with a `ResultStore` when calling `execute`, because execution reads the store at
 * run time to reuse or write cached leaf results.
 *
 * @category services
 */
export class GraphExecutor extends Context.Service<GraphExecutor, GraphExecutorShape>()($I.id("GraphExecutor")) {}

const getLeafNodes = <A>(graph: EffectGraph<A>): ReadonlyArray<GraphNode<A>> =>
  A.filter(toArray(graph), (node) => A.isReadonlyArrayEmpty(getChildren(graph, node.id)))

const clampConcurrency = (requested: number): number =>
  Number.isFinite(requested) && Num.isGreaterThanOrEqualTo(requested, 1)
    ? Num.clamp(Math.floor(requested), {
        maximum: Types.MAX_PARALLEL_CONCURRENCY,
        minimum: 1
      })
    : 1

const concurrencyOf: (strategy: Types.ExecutionStrategy) => number = Types.ExecutionStrategy.match({
  Sequential: () => 1,
  Parallel: (parallel) => clampConcurrency(parallel.concurrency),
  Batch: () => 1,
  Streaming: () => 1
})

const isEffectGraph = (value: unknown): value is EffectGraph<unknown> =>
  P.hasProperty(value, "graph") && P.hasProperty(value, "indexToNodeId") && P.hasProperty(value, "nodeIdToIndex")

const applyWithTimeout: {
  <A, B, R, E>(
    operation: GraphOperation<A, B, R, E>,
    leafNode: GraphNode<A>,
    timeout: O.Option<Duration.Duration>
  ): Effect.Effect<ReadonlyArray<GraphNode<B>>, E | TimeoutError, R>
  <A>(
    leafNode: GraphNode<A>,
    timeout: O.Option<Duration.Duration>
  ): <B, R, E>(operation: GraphOperation<A, B, R, E>) => Effect.Effect<ReadonlyArray<GraphNode<B>>, E | TimeoutError, R>
} = dual(
  3,
  <A, B, R, E>(
    operation: GraphOperation<A, B, R, E>,
    leafNode: GraphNode<A>,
    timeout: O.Option<Duration.Duration>
  ): Effect.Effect<ReadonlyArray<GraphNode<B>>, E | TimeoutError, R> =>
    O.match(timeout, {
      onNone: () => operation.operation.run(leafNode),
      onSome: (duration) =>
        Effect.timeoutOrElse(operation.operation.run(leafNode), {
          duration,
          orElse: () =>
            Effect.fail(
              TimeoutError.make({
                nodeId: leafNode.id,
                operationName: operation.operation.name,
                timeoutMs: Duration.toMillis(duration)
              })
            )
        })
    })
)

const cacheResult: {
  <B>(
    store: ResultStore.ResultStoreShape,
    key: ResultStore.ResultKey,
    newNodes: ReadonlyArray<GraphNode<B>>
  ): Effect.Effect<void, ExecutionError>
  <B>(
    key: ResultStore.ResultKey,
    newNodes: ReadonlyArray<GraphNode<B>>
  ): (store: ResultStore.ResultStoreShape) => Effect.Effect<void, ExecutionError>
} = dual(
  3,
  Effect.fn("GraphExecutor.cacheResult")(function* <B>(
    store: ResultStore.ResultStoreShape,
    key: ResultStore.ResultKey,
    newNodes: ReadonlyArray<GraphNode<B>>
  ): Effect.fn.Return<void, ExecutionError> {
    const executionId = yield* Types.generateExecutionId
    const opResult = yield* Types.makeOperationResult(executionId, {
      originalGraph: O.none(),
      newNodes,
      errors: A.empty<unknown>(),
      metrics: Types.ExecutionMetrics.empty()
    })
    yield* Effect.mapError(store.store(key, ResultStore.AnyOperationResult.make(opResult)), (e) =>
      ExecutionError.make({ cause: O.some(e), message: "Storage store failed" })
    )
  })
)

const applyOne: {
  <A, B, R, E>(
    store: ResultStore.ResultStoreShape,
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    timeout: O.Option<Duration.Duration>,
    leafNode: GraphNode<A>
  ): Effect.Effect<Application, ExecutionError, R>
  <A, B, R, E>(
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    timeout: O.Option<Duration.Duration>,
    leafNode: GraphNode<A>
  ): (store: ResultStore.ResultStoreShape) => Effect.Effect<Application, ExecutionError, R>
} = dual(
  5,
  Effect.fn("GraphExecutor.applyOne")(function* <A, B, R, E>(
    store: ResultStore.ResultStoreShape,
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    timeout: O.Option<Duration.Duration>,
    leafNode: GraphNode<A>
  ): Effect.fn.Return<Application, ExecutionError, R> {
    yield* Obs.noteNlpStep(operation.operation.name)

    const key = ResultStore.ResultKey.new(operation.operation.name, leafNode.id)
    const cached = cache
      ? yield* Effect.mapError(store.get(key), (e) =>
          ExecutionError.make({
            cause: O.some(e),
            message: "Storage retrieve failed"
          })
        )
      : O.none<ResultStore.AnyOperationResult>()

    if (O.isSome(cached)) {
      return {
        errors: cached.value.errors,
        fromCache: true,
        newNodes: cached.value.newNodes
      }
    }

    const result = yield* Effect.result(applyWithTimeout(operation, leafNode, timeout))
    return yield* Result.match(result, {
      onFailure: (failure): Effect.Effect<Application, ExecutionError> =>
        Effect.succeed({
          errors: A.of(failure),
          fromCache: false,
          newNodes: A.empty<GraphNode<unknown>>()
        }),
      onSuccess: (newNodes): Effect.Effect<Application, ExecutionError> =>
        (cache ? cacheResult(store, key, newNodes) : Effect.void).pipe(
          Effect.as({
            errors: A.empty<unknown>(),
            fromCache: false,
            newNodes
          })
        )
    })
  })
)

const foldApplications: {
  (applications: ReadonlyArray<Application>, nodesProcessed: number, durationMs: number): ExecutionFold
  (nodesProcessed: number, durationMs: number): (applications: ReadonlyArray<Application>) => ExecutionFold
} = dual(3, (applications: ReadonlyArray<Application>, nodesProcessed: number, durationMs: number): ExecutionFold => ({
  errors: A.flatMap(applications, (r) => r.errors),
  metrics: Types.ExecutionMetrics.make({
    cacheHits: S.Natural.make(A.length(A.filter(applications, (r) => r.fromCache))),
    cacheMisses: S.Natural.make(A.length(A.filter(applications, (r) => !r.fromCache))),
    duration: Duration.millis(durationMs),
    nodesCreated: S.Natural.make(A.reduce(applications, 0, (sum, r) => sum + A.length(r.newNodes))),
    nodesProcessed: S.Natural.make(nodesProcessed),
    tokensConsumed: S.Natural.make(0)
  }),
  newNodes: A.flatMap(applications, (r) => r.newNodes)
}))

const runStrategy: {
  <A, B, R, E>(
    store: ResultStore.ResultStoreShape,
    leafNodes: ReadonlyArray<GraphNode<A>>,
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    concurrency: number,
    timeout: O.Option<Duration.Duration>
  ): Effect.Effect<ExecutionFold, ExecutionError, R>
  <A, B, R, E>(
    leafNodes: ReadonlyArray<GraphNode<A>>,
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    concurrency: number,
    timeout: O.Option<Duration.Duration>
  ): (store: ResultStore.ResultStoreShape) => Effect.Effect<ExecutionFold, ExecutionError, R>
} = dual(
  6,
  Effect.fn("GraphExecutor.runStrategy")(function* <A, B, R, E>(
    store: ResultStore.ResultStoreShape,
    leafNodes: ReadonlyArray<GraphNode<A>>,
    operation: GraphOperation<A, B, R, E>,
    cache: boolean,
    concurrency: number,
    timeout: O.Option<Duration.Duration>
  ): Effect.fn.Return<ExecutionFold, ExecutionError, R> {
    yield* Obs.noteNlpStep(operation.operation.name)
    const startTime = yield* Clock.currentTimeMillis
    const applications = yield* Effect.forEach(
      leafNodes,
      (leafNode) => applyOne(store, operation, cache, timeout, leafNode),
      { concurrency }
    )
    const endTime = yield* Clock.currentTimeMillis
    return foldApplications(applications, A.length(leafNodes), endTime - startTime)
  })
)

const estimateCost: GraphExecutorShape["estimateCost"] = dual(
  2,
  Effect.fn("GraphExecutor.estimateCost")(function* <A, B, R, E>(
    graph: EffectGraph<A>,
    operation: GraphOperation<A, B, R, E>
  ): Effect.fn.Return<Types.OperationCost> {
    const leafNodes = getLeafNodes(graph)
    return yield* O.match(A.head(leafNodes), {
      onNone: () => Effect.succeed(Types.OperationCost.zero()),
      onSome: flow(operation.estimateCost, Effect.map(Types.OperationCost.scale(A.length(leafNodes))))
    })
  })
)

/** What an execution over no leaves reports. */
const emptyFold = (): ExecutionFold => ({
  errors: A.empty<unknown>(),
  metrics: Types.ExecutionMetrics.empty(),
  newNodes: A.empty<GraphNode<unknown>>()
})

/** One execution: the graph, the operation applied to its leaves and the options given, if any. */
interface ExecuteRun<A, B, R, E> {
  readonly graph: EffectGraph<A>
  readonly operation: GraphOperation<A, B, R, E>
  readonly options: (typeof Types.ExecutionOptions)["~type.make.in"] | undefined
}

const executeRun = Effect.fnUntraced(function* <A, B, R, E>(
  run: ExecuteRun<A, B, R, E>
): Effect.fn.Return<Types.OperationResult<unknown, unknown>, ExecutionError, R | ResultStore.ResultStore> {
  const { graph, operation } = run
  const opts = Types.ExecutionOptions.make({ ...run.options })
  const executionId = yield* Types.generateExecutionId
  const leafNodes = getLeafNodes(graph)
  const store = yield* ResultStore.ResultStore
  const fold: ExecutionFold = A.isReadonlyArrayEmpty(leafNodes)
    ? emptyFold()
    : yield* runStrategy(store, leafNodes, operation, opts.cache, concurrencyOf(opts.strategy), opts.timeout)
  return yield* Types.makeOperationResult(executionId, {
    originalGraph: graph,
    newNodes: fold.newNodes,
    errors: fold.errors,
    metrics: fold.metrics
  })
})

const executeTraced = Effect.fn("GraphExecutor.execute")(function* <A, B, R, E>(
  run: ExecuteRun<A, B, R, E>
): Effect.fn.Return<Types.OperationResult<unknown, unknown>, ExecutionError, R | ResultStore.ResultStore> {
  return yield* executeRun(run).pipe(
    Obs.nlpStep(run.operation.operation.name),
    Obs.observeNlpWorkflow("GraphExecutor.execute")
  )
})

const execute: GraphExecutorShape["execute"] = dual(
  (args) => args.length >= 3 || isEffectGraph(args[0]),
  <A, B, R, E>(
    graph: EffectGraph<A>,
    operation: GraphOperation<A, B, R, E>,
    options?: (typeof Types.ExecutionOptions)["~type.make.in"]
  ): Effect.Effect<Types.OperationResult<unknown, unknown>, ExecutionError, R | ResultStore.ResultStore> =>
    executeTraced({ graph, operation, options })
)

const validate: GraphExecutorShape["validate"] = dual(
  2,
  Effect.fn("GraphExecutor.validate")(function* <A, B, R, E>(
    graph: EffectGraph<A>,
    operation: GraphOperation<A, B, R, E>
  ): Effect.fn.Return<Types.ValidationResult> {
    const leafNodes = getLeafNodes(graph)
    if (A.isReadonlyArrayEmpty(leafNodes)) {
      return Types.ValidationResult.withWarnings(Types.ValidationResult.valid(), [
        "No leaf nodes to apply operation to"
      ])
    }
    const validations = yield* Effect.forEach(leafNodes, operation.validate, { concurrency: 4 })
    const errors = A.flatMap(validations, (v) => v.errors)
    const warnings = A.flatMap(validations, (v) => v.warnings)
    return Types.ValidationResult.make({ errors, valid: A.isReadonlyArrayEmpty(errors), warnings })
  })
)

const makeGraphExecutor = Effect.succeed(
  GraphExecutor.of({
    estimateCost,
    execute,
    validate
  })
)

/**
 * Live {@link GraphExecutor} layer.
 *
 * **Details**
 *
 * The layer constructs only the executor service. Effects returned from `GraphExecutor.execute` still require a
 * `ResultStore` so callers can choose the cache implementation per run.
 *
 * **Example** (Estimate the cost of an operation over an empty graph)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import * as Effect from "effect/Effect"
 *
 * import { empty } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 * import { GraphExecutor, GraphExecutorLive } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
 *
 * const cost = Effect.runSync(
 *   Effect.gen(function* () {
 *     const executor = yield* GraphExecutor
 *     return yield* executor.estimateCost(empty<string>(), trim)
 *   }).pipe(Effect.provide(GraphExecutorLive))
 * )
 *
 * Duration.toMillis(cost.estimatedTime)
 * // => 0
 * ```
 *
 * @category layers
 */
export const GraphExecutorLive: Layer.Layer<GraphExecutor> = Layer.effect(GraphExecutor, makeGraphExecutor)

/**
 * Test layer providing both the executor and its in-memory result store.
 *
 * **Details**
 *
 * Use this layer for examples and tests that run `execute` directly. It starts with an empty cache and satisfies the
 * executor's run-time `ResultStore` requirement.
 *
 * **Example** (Validate an empty graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { empty } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 * import { GraphExecutor, GraphExecutorTest } from "@beep/nlp-processing/Graph/GraphOperations/Executor"
 *
 * const validation = Effect.runSync(
 *   Effect.gen(function* () {
 *     const executor = yield* GraphExecutor
 *     return yield* executor.validate(empty<string>(), trim)
 *   }).pipe(Effect.provide(GraphExecutorTest))
 * )
 *
 * validation.warnings
 * // => ["No leaf nodes to apply operation to"]
 * ```
 *
 * @category layers
 */
export const GraphExecutorTest: Layer.Layer<GraphExecutor | ResultStore.ResultStore> = Layer.merge(
  GraphExecutorLive,
  ResultStore.ResultStoreTest
)
