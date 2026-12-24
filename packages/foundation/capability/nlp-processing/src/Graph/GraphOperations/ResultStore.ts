/**
 * The result store: a cache of graph-operation results keyed by operation term and node id.
 *
 * **Details**
 *
 * Results are type-erased at this boundary ({@link AnyOperationResult}). The in-memory store counts a hit on each
 * read, reports its statistics and drops entries older than a cutoff on `gc`. `store` takes the key first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { TermIri } from "@beep/rdf/Term"

import { $I } from "../../internal/identity.ts"
import { NodeId, NodeMetadata } from "../EffectGraph.ts"
import type { StorageError } from "./Errors.schema.ts"
import { ExecutionId, ExecutionMetrics } from "./Types.ts"

/**
 * Type-erased operation result stored in the heterogeneous graph-operation cache.
 *
 * **Example** (Store an empty result)
 *
 * ```ts
 * import { AnyOperationResult } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 * import { ExecutionId, ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * const result = AnyOperationResult.make({
 *   errors: [],
 *   executionId: ExecutionId.make("exec-1"),
 *   metrics: ExecutionMetrics.empty(),
 *   newNodes: [],
 *   originalGraph: null,
 *   timestamp: 0
 * })
 * result.executionId
 * // => "exec-1"
 * ```
 *
 * @see {@link AnyOperationResult.Encoded} for fields such as `errors` and `executionId`
 * @category models
 */
export class AnyOperationResult extends S.Opaque<AnyOperationResult, { readonly brand: unique symbol }>()(
  S.Struct({
    errors: S.Array(S.Unknown).annotateKey({ description: "The per-node errors of the execution." }),
    executionId: ExecutionId.annotateKey({ description: "The execution that produced the result." }),
    metrics: S.Struct(ExecutionMetrics.fields).annotateKey({ description: "The execution's metrics." }),
    newNodes: S.Array(
      S.Struct({
        data: S.Unknown,
        id: NodeId,
        metadata: NodeMetadata,
        parentId: S.Option(NodeId)
      }).pipe(
        $I.annotate("AnyGraphNode", {
          description: "Graph node whose payload is intentionally type-erased at the result-store boundary."
        })
      )
    ).annotateKey({ description: "The nodes the execution created." }),
    originalGraph: S.Unknown.annotateKey({ description: "The graph the execution ran on." }),
    timestamp: S.Finite.annotateKey({ description: "When the execution finished, in epoch milliseconds." })
  }).pipe(
    $I.annotate("AnyOperationResult", {
      description: "Type-erased operation result stored in the heterogeneous graph-operation cache."
    })
  )
) {}

export declare namespace AnyOperationResult {
  /**
   * Encoded representation of {@link AnyOperationResult}.
   *
   * @see {@link AnyOperationResult} for the schema that checks fields such as `errors` and `executionId`
   * @category models
   */
  export interface Encoded {
    readonly errors: ReadonlyArray<unknown>
    readonly executionId: string
    readonly metrics: ExecutionMetrics.Encoded
    readonly newNodes: ReadonlyArray<{
      readonly data: unknown
      readonly id: string
      readonly metadata: NodeMetadata.Encoded
      readonly parentId: O.Option<string>
    }>
    readonly originalGraph: unknown
    readonly timestamp: number
  }
}

/**
 * Cache key: an operation term paired with a node id.
 *
 * **Example** (Render a key)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { ResultKey } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * ResultKey.toString(ResultKey.new(TermIri.make("https://example.org/op#trim"), NodeId.make("node-1")))
 * // => "https://example.org/op#trim:node-1"
 * ```
 *
 * @see {@link ResultKey.Encoded} for the `nodeId` and `operationName` fields
 * @category models
 */
export class ResultKey extends S.Opaque<ResultKey, { readonly brand: unique symbol }>()(
  S.Struct({
    nodeId: NodeId.annotateKey({ description: "The node the result belongs to." }),
    operationName: TermIri.annotateKey({ description: "The operation that produced the result." })
  }).pipe($I.annotate("ResultKey", { description: "Cache key: an operation term paired with a node id." }))
) {
  /**
   * Build a key from an operation term and a node id.
   *
   * **Example** (Build a key)
   *
   * ```ts
   * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
   * import { ResultKey } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
   * import { TermIri } from "@beep/rdf/Term"
   *
   * ResultKey.new(TermIri.make("https://example.org/op#trim"), NodeId.make("node-1")).nodeId
   * // => "node-1"
   * ```
   *
   * @category constructors
   */
  static readonly new: {
    /**
     * Data-first: the operation term, then the node id.
     *
     * **Example** (Build a key from both values)
     *
     * ```ts
     * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { ResultKey } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
     * import { TermIri } from "@beep/rdf/Term"
     *
     * ResultKey.new(TermIri.make("https://example.org/op#trim"), NodeId.make("node-1")).operationName
     * // => "https://example.org/op#trim"
     * ```
     */
    (operationName: TermIri, nodeId: NodeId): ResultKey
    /**
     * Data-last: the node id first, the operation term applied last.
     *
     * **Example** (Build a key in a pipe)
     *
     * ```ts
     * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
     * import { ResultKey } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
     * import { TermIri } from "@beep/rdf/Term"
     *
     * ResultKey.new(NodeId.make("node-1"))(TermIri.make("https://example.org/op#trim")).nodeId
     * // => "node-1"
     * ```
     */
    (nodeId: NodeId): (operationName: TermIri) => ResultKey
  } = dual(2, (operationName: TermIri, nodeId: NodeId): ResultKey => ResultKey.make({ nodeId, operationName }))

  /**
   * Render a key as `operation:nodeId`, the store's map key.
   *
   * **Example** (Render a key as text)
   *
   * ```ts
   * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
   * import { ResultKey } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
   * import { TermIri } from "@beep/rdf/Term"
   *
   * ResultKey.toString(ResultKey.make({ nodeId: NodeId.make("n"), operationName: TermIri.make("https://example.org/op") }))
   * // => "https://example.org/op:n"
   * ```
   *
   * @category formatting
   */
  static override readonly toString = (key: ResultKey): string => `${key.operationName}:${key.nodeId}`
}

export declare namespace ResultKey {
  /**
   * Encoded representation of {@link ResultKey}.
   *
   * @see {@link ResultKey} for the schema that checks the `nodeId` and `operationName` fields
   * @category models
   */
  export interface Encoded {
    readonly nodeId: string
    readonly operationName: string
  }
}

/**
 * Cached graph-operation result with its key, insertion timestamp, and accumulated hit count.
 *
 * **Example** (Count no hits yet)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { AnyOperationResult, ResultKey, StoredResult } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 * import { ExecutionId, ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const stored = StoredResult.make({
 *   hits: 0,
 *   key: ResultKey.new(TermIri.make("https://example.org/op"), NodeId.make("n")),
 *   result: AnyOperationResult.make({
 *     errors: [],
 *     executionId: ExecutionId.make("exec-1"),
 *     metrics: ExecutionMetrics.empty(),
 *     newNodes: [],
 *     originalGraph: null,
 *     timestamp: 0
 *   }),
 *   timestamp: 0
 * })
 * stored.hits
 * // => 0
 * ```
 *
 * @see {@link StoredResult.Encoded} for fields such as `hits` and `key`
 * @category models
 */
export class StoredResult extends S.Opaque<StoredResult, { readonly brand: unique symbol }>()(
  S.Struct({
    hits: S.Natural.annotateKey({ description: "How many times the result was read." }),
    key: S.Struct(ResultKey.fields).annotateKey({ description: "The result's key." }),
    result: AnyOperationResult.annotateKey({ description: "The stored result." }),
    timestamp: S.Finite.annotateKey({ description: "When the result was stored, in epoch milliseconds." })
  }).pipe(
    $I.annotate("StoredResult", {
      description: "Cached graph-operation result with its key, insertion timestamp, and accumulated hit count."
    })
  )
) {}

export declare namespace StoredResult {
  /**
   * Encoded representation of {@link StoredResult}.
   *
   * @see {@link StoredResult} for the schema that checks fields such as `hits` and `key`
   * @category models
   */
  export interface Encoded {
    readonly hits: number
    readonly key: ResultKey.Encoded
    readonly result: AnyOperationResult.Encoded
    readonly timestamp: number
  }
}

/**
 * Statistics about the cache.
 *
 * **Example** (Describe an empty cache)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { CacheStats } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 *
 * CacheStats.make({ newestEntry: O.none(), oldestEntry: O.none(), size: 0, totalHits: 0 }).size
 * // => 0
 * ```
 *
 * @see {@link CacheStats.Encoded} for fields such as `newestEntry` and `oldestEntry`
 * @category models
 */
export class CacheStats extends S.Opaque<CacheStats, { readonly brand: unique symbol }>()(
  S.Struct({
    newestEntry: S.Option(S.Finite).annotateKey({ description: "When the newest entry was stored, if any." }),
    oldestEntry: S.Option(S.Finite).annotateKey({ description: "When the oldest entry was stored, if any." }),
    size: S.Natural.annotateKey({ description: "How many entries the cache holds." }),
    totalHits: S.Natural.annotateKey({ description: "How many reads the entries served." })
  }).pipe($I.annotate("CacheStats", { description: "Statistics about the cache." }))
) {}

export declare namespace CacheStats {
  /**
   * Encoded representation of {@link CacheStats}.
   *
   * @see {@link CacheStats} for the schema that checks fields such as `newestEntry` and `oldestEntry`
   * @category models
   */
  export interface Encoded {
    readonly newestEntry: O.Option<number>
    readonly oldestEntry: O.Option<number>
    readonly size: number
    readonly totalHits: number
  }
}

/**
 * The operations of a result store.
 *
 * @category services
 */
export interface ResultStoreShape {
  readonly clear: Effect.Effect<void, StorageError>
  readonly delete: (key: ResultKey) => Effect.Effect<void, StorageError>
  readonly gc: (olderThanMs: number) => Effect.Effect<number, StorageError>
  readonly get: (key: ResultKey) => Effect.Effect<O.Option<AnyOperationResult>, StorageError>
  readonly has: (key: ResultKey) => Effect.Effect<boolean>
  readonly stats: Effect.Effect<CacheStats>
  /**
   * Store a result under its key, with no hits yet and the current time.
   */
  readonly store: {
    /**
     * Data-last: the result first, the key applied last.
     *
     * **Example** (Store a result in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
     * import {
     *   AnyOperationResult,
     *   ResultKey,
     *   ResultStore,
     *   ResultStoreLive,
     *   type ResultStoreShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
     * import { ExecutionId, ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
     * import { TermIri } from "@beep/rdf/Term"
     *
     * const key = ResultKey.new(TermIri.make("https://example.org/op"), NodeId.make("n"))
     * const result = AnyOperationResult.make({
     *   errors: [],
     *   executionId: ExecutionId.make("exec-1"),
     *   metrics: ExecutionMetrics.empty(),
     *   newNodes: [],
     *   originalGraph: null,
     *   timestamp: 0
     * })
     * const program = ResultStore.use((store: ResultStoreShape) =>
     *   pipe(key, store.store(result), Effect.andThen(store.has(key)))
     * )
     * Effect.runSync(program.pipe(Effect.provide(ResultStoreLive)))
     * // => true
     * ```
     */
    (result: AnyOperationResult): (self: ResultKey) => Effect.Effect<void, StorageError>
    /**
     * Data-first: the key, then the result.
     *
     * **Example** (Store a result under a key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
     * import {
     *   AnyOperationResult,
     *   ResultKey,
     *   ResultStore,
     *   ResultStoreLive,
     *   type ResultStoreShape
     * } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
     * import { ExecutionId, ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
     * import { TermIri } from "@beep/rdf/Term"
     *
     * const key = ResultKey.new(TermIri.make("https://example.org/op"), NodeId.make("n"))
     * const result = AnyOperationResult.make({
     *   errors: [],
     *   executionId: ExecutionId.make("exec-1"),
     *   metrics: ExecutionMetrics.empty(),
     *   newNodes: [],
     *   originalGraph: null,
     *   timestamp: 0
     * })
     * const program = ResultStore.use((store: ResultStoreShape) => store.store(key, result).pipe(Effect.andThen(store.stats)))
     * Effect.runSync(program.pipe(Effect.provide(ResultStoreLive))).size
     * // => 1
     * ```
     */
    (self: ResultKey, result: AnyOperationResult): Effect.Effect<void, StorageError>
  }
}

/**
 * The result store service.
 *
 * **Example** (Read an empty store's size)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ResultStore, ResultStoreLive } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 *
 * Effect.runSync(ResultStore.use((store) => store.stats).pipe(Effect.provide(ResultStoreLive))).size
 * // => 0
 * ```
 *
 * @category services
 */
export class ResultStore extends Context.Service<ResultStore, ResultStoreShape>()($I.id("ResultStore")) {}

const bumpHits = (stored: StoredResult): StoredResult =>
  StoredResult.make(Struct.assign(stored, { hits: S.Natural.make(stored.hits + 1) }))

const makeResultStore = Ref.make<HashMap.HashMap<string, StoredResult>>(HashMap.empty()).pipe(
  Effect.map((storeRef) =>
    ResultStore.of({
      clear: Ref.set(storeRef, HashMap.empty()),

      delete: Effect.fn("ResultStore.delete")(function* (key: ResultKey): Effect.fn.Return<void> {
        yield* Ref.update(storeRef, HashMap.remove(ResultKey.toString(key)))
      }),

      gc: Effect.fn("ResultStore.gc")(function* (olderThanMs: number): Effect.fn.Return<number> {
        const cutoff = (yield* Clock.currentTimeMillis) - olderThanMs
        const map = yield* Ref.get(storeRef)
        const kept = HashMap.filter(map, (value) => value.timestamp >= cutoff)
        yield* Ref.set(storeRef, kept)
        return HashMap.size(map) - HashMap.size(kept)
      }),

      get: Effect.fn("ResultStore.get")(function* (key: ResultKey): Effect.fn.Return<O.Option<AnyOperationResult>> {
        const keyStr = ResultKey.toString(key)
        const found = (yield* Ref.get(storeRef)).pipe(HashMap.get(keyStr))
        yield* O.match(found, {
          onNone: () => Effect.void,
          onSome: (stored) => Ref.update(storeRef, HashMap.set(keyStr, bumpHits(stored)))
        })
        return O.map(found, (stored) => AnyOperationResult.make(stored.result))
      }),

      has: Effect.fn("ResultStore.has")(function* (key: ResultKey): Effect.fn.Return<boolean> {
        const map = yield* Ref.get(storeRef)
        return HashMap.has(map, ResultKey.toString(key))
      }),

      stats: Ref.get(storeRef).pipe(
        Effect.map((map) => {
          const entries = map.pipe(HashMap.values, A.fromIterable)
          const timestamps = A.map(entries, (e) => e.timestamp)
          return CacheStats.make({
            newestEntry: A.match(timestamps, {
              onEmpty: O.none<number>,
              onNonEmpty: (ts) => O.some(A.max(ts, Num.Order))
            }),
            oldestEntry: A.match(timestamps, {
              onEmpty: O.none<number>,
              onNonEmpty: (ts) => O.some(A.min(ts, Num.Order))
            }),
            size: S.Natural.make(HashMap.size(map)),
            totalHits: S.Natural.make(Num.sumAll(A.map(entries, (e) => e.hits)))
          })
        })
      ),

      store: dual(
        2,
        Effect.fn("ResultStore.store")(function* (self: ResultKey, result: AnyOperationResult): Effect.fn.Return<void> {
          const timestamp = yield* Clock.currentTimeMillis
          const stored = StoredResult.make({
            hits: S.Natural.make(0),
            key: self,
            result: AnyOperationResult.make(result),
            timestamp
          })
          yield* Ref.update(storeRef, HashMap.set(ResultKey.toString(self), stored))
        })
      )
    })
  )
)

/**
 * The in-memory result store.
 *
 * **Example** (Check an empty store)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { ResultKey, ResultStore, ResultStoreLive } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const key = ResultKey.new(TermIri.make("https://example.org/op"), NodeId.make("n"))
 * Effect.runSync(ResultStore.use((store) => store.has(key)).pipe(Effect.provide(ResultStoreLive)))
 * // => false
 * ```
 *
 * @category layers
 */
export const ResultStoreLive: Layer.Layer<ResultStore> = Layer.effect(ResultStore, makeResultStore)

/**
 * The result store for tests: the in-memory store, fresh for each provision.
 *
 * **Example** (Read a fresh test store)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ResultStore, ResultStoreTest } from "@beep/nlp-processing/Graph/GraphOperations/ResultStore"
 *
 * Effect.runSync(ResultStore.use((store) => store.stats).pipe(Effect.provide(ResultStoreTest))).totalHits
 * // => 0
 * ```
 *
 * @category layers
 */
export const ResultStoreTest: Layer.Layer<ResultStore> = ResultStoreLive
