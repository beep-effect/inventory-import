/**
 * The types of graph operations: execution strategies and options, metrics, cost estimates, validation results,
 * operation categories and operation results.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../internal/identity.ts"
import type { GraphNode } from "../EffectGraph.ts"

/**
 * The highest concurrency a parallel execution may ask for.
 *
 * **Example** (Read the ceiling)
 *
 * ```ts
 * import { MAX_PARALLEL_CONCURRENCY } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * MAX_PARALLEL_CONCURRENCY
 * // => 64
 * ```
 *
 * @category constants
 */
export const MAX_PARALLEL_CONCURRENCY = 64

/**
 * Strategy determining how an operation is executed across the graph's nodes.
 *
 * **Example** (Pick a parallel strategy)
 *
 * ```ts
 * import { ExecutionStrategy } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ExecutionStrategy.Parallel(4)._tag
 * // => "Parallel"
 * ```
 *
 * @see {@link ExecutionStrategy.Encoded} for the input alternatives including `Sequential.Encoded` and `Parallel.Encoded`
 * @category models
 */
export const ExecutionStrategy = S.TaggedUnion({
  Sequential: {},
  Parallel: { concurrency: S.Finite.annotateKey({ description: "How many nodes run at once." }) },
  Batch: { batchSize: S.Finite.annotateKey({ description: "How many nodes run in one batch." }) },
  Streaming: {}
}).pipe(
  withStatics((schema) => ({
    Sequential: schema.cases.Sequential.make({}),
    Parallel: (concurrency: number) => schema.cases.Parallel.make({ concurrency }),
    Batch: (batchSize: number) => schema.cases.Batch.make({ batchSize }),
    Streaming: schema.cases.Streaming.make({})
  })),
  $I.annotate("ExecutionStrategy", {
    description: "Strategy determining how an operation is executed across the graph's nodes."
  })
)

export type ExecutionStrategy = typeof ExecutionStrategy.Type

export declare namespace ExecutionStrategy {
  /**
   * One node at a time.
   *
   * @category models
   */
  export type Sequential = Extract<ExecutionStrategy, { readonly _tag: "Sequential" }>
  /**
   * The wire representation of the `Sequential` case of `ExecutionStrategy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Sequential {
    /**
     * Encoded representation of {@link ExecutionStrategy.Sequential}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Sequential"
    }
  }
  /**
   * Several nodes at once.
   *
   * @category models
   */
  export type Parallel = Extract<ExecutionStrategy, { readonly _tag: "Parallel" }>
  /**
   * The wire representation of the `Parallel` case of `ExecutionStrategy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Parallel {
    /**
     * Encoded representation of {@link ExecutionStrategy.Parallel}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Parallel"
      readonly concurrency: number
    }
  }
  /**
   * Nodes in batches.
   *
   * @category models
   */
  export type Batch = Extract<ExecutionStrategy, { readonly _tag: "Batch" }>
  /**
   * The wire representation of the `Batch` case of `ExecutionStrategy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Batch {
    /**
     * Encoded representation of {@link ExecutionStrategy.Batch}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Batch"
      readonly batchSize: number
    }
  }
  /**
   * Nodes as a stream.
   *
   * @category models
   */
  export type Streaming = Extract<ExecutionStrategy, { readonly _tag: "Streaming" }>
  /**
   * The wire representation of the `Streaming` case of `ExecutionStrategy` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Streaming {
    /**
     * Encoded representation of {@link ExecutionStrategy.Streaming}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Streaming"
    }
  }
  /**
   * Encoded representation of {@link ExecutionStrategy}.
   *
   * @see {@link ExecutionStrategy} for the schema that distinguishes the cases including `Sequential.Encoded` and `Parallel.Encoded`
   * @category models
   */
  export type Encoded = Sequential.Encoded | Parallel.Encoded | Batch.Encoded | Streaming.Encoded
}

/**
 * Metrics accumulated while applying an operation to graph leaves.
 *
 * **Example** (Start from empty metrics)
 *
 * ```ts
 * import { ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ExecutionMetrics.empty().nodesProcessed
 * // => 0
 * ```
 *
 * @see {@link ExecutionMetrics.Encoded} for fields such as `cacheHits` and `cacheMisses`
 * @category models
 */
export class ExecutionMetrics extends S.Opaque<ExecutionMetrics, { readonly brand: unique symbol }>()(
  S.Struct({
    cacheHits: S.Natural.annotateKey({ description: "Results read from the cache." }),
    cacheMisses: S.Natural.annotateKey({ description: "Results the cache did not hold." }),
    duration: S.Duration.annotateKey({ description: "How long the execution took." }),
    nodesCreated: S.Natural.annotateKey({ description: "Nodes the execution created." }),
    nodesProcessed: S.Natural.annotateKey({ description: "Nodes the execution processed." }),
    tokensConsumed: S.Natural.annotateKey({ description: "Tokens consumed by LLM-backed operations." })
  }).pipe(
    $I.annotate("ExecutionMetrics", {
      description: "Metrics accumulated while applying an operation to graph leaves."
    })
  )
) {
  /**
   * Metrics with every count at zero and a zero duration.
   *
   * **Example** (Read empty metrics)
   *
   * ```ts
   * import { ExecutionMetrics } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ExecutionMetrics.empty().cacheHits
   * // => 0
   * ```
   *
   * @category constructors
   */
  static readonly empty = (): ExecutionMetrics =>
    ExecutionMetrics.make({
      cacheHits: S.Natural.make(0),
      cacheMisses: S.Natural.make(0),
      duration: Duration.zero,
      nodesCreated: S.Natural.make(0),
      nodesProcessed: S.Natural.make(0),
      tokensConsumed: S.Natural.make(0)
    })
}

export declare namespace ExecutionMetrics {
  /**
   * Encoded representation of {@link ExecutionMetrics}.
   *
   * @see {@link ExecutionMetrics} for the schema that checks fields such as `cacheHits` and `cacheMisses`
   * @category models
   */
  export interface Encoded {
    readonly cacheHits: number
    readonly cacheMisses: number
    readonly duration: Duration.Duration
    readonly nodesCreated: number
    readonly nodesProcessed: number
    readonly tokensConsumed: number
  }
}

/**
 * Asymptotic complexity class used to scale an OperationCost.
 *
 * **Example** (Check a linear class)
 *
 * ```ts
 * import { Complexity } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * Complexity.is("O(n)")
 * // => true
 * ```
 *
 * @see {@link Complexity.Encoded} for the four growth rates from constant through quadratic
 * @see {@link OperationCost} for the cost estimate that records this growth rate
 * @category models
 */
// literal-case: big-O notation is the standard spelling of a complexity class
export const Complexity = LiteralKit(["O(1)", "O(n)", "O(n log n)", "O(n^2)"]).pipe(
  $I.annotate("Complexity", { description: "Asymptotic complexity class used to scale an OperationCost." })
)

export type Complexity = typeof Complexity.Type

export declare namespace Complexity {
  /**
   * Encoded representation of {@link Complexity}.
   *
   * @see {@link Complexity} for the schema that checks the four growth rates from constant through quadratic
   * @category models
   */
  export type Encoded = "O(1)" | "O(n)" | "O(n log n)" | "O(n^2)"
}

const NonNegativeFinite = S.Finite.check(S.isGreaterThanOrEqualTo(0))

const costFields = {
  estimatedTime: S.Duration.annotateKey({ description: "How long the operation is expected to take." }),
  memoryCost: NonNegativeFinite.annotateKey({ description: "Memory cost in bytes." }),
  tokenCost: NonNegativeFinite.annotateKey({ description: "LLM token cost in tokens." })
}

/**
 * Cost estimate for an operation whose time complexity is constant.
 *
 * **Example** (Estimate a constant cost)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { ConstantOperationCost } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ConstantOperationCost.make({ estimatedTime: Duration.zero, memoryCost: 0, tokenCost: 0 }).complexity
 * // => "O(1)"
 * ```
 *
 * @see {@link ConstantOperationCost.Encoded} for fields such as `complexity` and `estimatedTime`
 * @category models
 */
export class ConstantOperationCost extends S.Opaque<ConstantOperationCost, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: big-O notation is the standard spelling of a complexity class
    complexity: S.tag("O(1)").annotateKey({ description: "The operation's complexity class." }),
    ...costFields
  }).pipe(
    $I.annotate("ConstantOperationCost", {
      description: "Cost estimate for an operation whose time complexity is constant."
    })
  )
) {}

export declare namespace ConstantOperationCost {
  /**
   * Encoded representation of {@link ConstantOperationCost}.
   *
   * @see {@link ConstantOperationCost} for the schema that checks fields such as `complexity` and `estimatedTime`
   * @category models
   */
  export interface Encoded {
    readonly complexity: "O(1)"
    readonly estimatedTime: Duration.Duration
    readonly memoryCost: number
    readonly tokenCost: number
  }
}

/**
 * Cost estimate for an operation whose time complexity is linear.
 *
 * **Example** (Estimate a linear cost)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { LinearOperationCost } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * LinearOperationCost.make({ estimatedTime: Duration.zero, memoryCost: 0, tokenCost: 0 }).complexity
 * // => "O(n)"
 * ```
 *
 * @see {@link LinearOperationCost.Encoded} for fields such as `complexity` and `estimatedTime`
 * @category models
 */
export class LinearOperationCost extends S.Opaque<LinearOperationCost, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: big-O notation is the standard spelling of a complexity class
    complexity: S.tag("O(n)").annotateKey({ description: "The operation's complexity class." }),
    ...costFields
  }).pipe(
    $I.annotate("LinearOperationCost", {
      description: "Cost estimate for an operation whose time complexity is linear."
    })
  )
) {}

export declare namespace LinearOperationCost {
  /**
   * Encoded representation of {@link LinearOperationCost}.
   *
   * @see {@link LinearOperationCost} for the schema that checks fields such as `complexity` and `estimatedTime`
   * @category models
   */
  export interface Encoded {
    readonly complexity: "O(n)"
    readonly estimatedTime: Duration.Duration
    readonly memoryCost: number
    readonly tokenCost: number
  }
}

/**
 * Cost estimate for an operation whose time complexity is linearithmic.
 *
 * **Example** (Estimate a linearithmic cost)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { LinearithmicOperationCost } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * LinearithmicOperationCost.make({ estimatedTime: Duration.zero, memoryCost: 0, tokenCost: 0 }).complexity
 * // => "O(n log n)"
 * ```
 *
 * @see {@link LinearithmicOperationCost.Encoded} for fields such as `complexity` and `estimatedTime`
 * @category models
 */
export class LinearithmicOperationCost extends S.Opaque<LinearithmicOperationCost, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: big-O notation is the standard spelling of a complexity class
    complexity: S.tag("O(n log n)").annotateKey({ description: "The operation's complexity class." }),
    ...costFields
  }).pipe(
    $I.annotate("LinearithmicOperationCost", {
      description: "Cost estimate for an operation whose time complexity is linearithmic."
    })
  )
) {}

export declare namespace LinearithmicOperationCost {
  /**
   * Encoded representation of {@link LinearithmicOperationCost}.
   *
   * @see {@link LinearithmicOperationCost} for the schema that checks fields such as `complexity` and `estimatedTime`
   * @category models
   */
  export interface Encoded {
    readonly complexity: "O(n log n)"
    readonly estimatedTime: Duration.Duration
    readonly memoryCost: number
    readonly tokenCost: number
  }
}

/**
 * Cost estimate for an operation whose time complexity is quadratic.
 *
 * **Example** (Estimate a quadratic cost)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { QuadraticOperationCost } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * QuadraticOperationCost.make({ estimatedTime: Duration.zero, memoryCost: 0, tokenCost: 0 }).complexity
 * // => "O(n^2)"
 * ```
 *
 * @see {@link QuadraticOperationCost.Encoded} for fields such as `complexity` and `estimatedTime`
 * @category models
 */
export class QuadraticOperationCost extends S.Opaque<QuadraticOperationCost, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: big-O notation is the standard spelling of a complexity class
    complexity: S.tag("O(n^2)").annotateKey({ description: "The operation's complexity class." }),
    ...costFields
  }).pipe(
    $I.annotate("QuadraticOperationCost", {
      description: "Cost estimate for an operation whose time complexity is quadratic."
    })
  )
) {}

export declare namespace QuadraticOperationCost {
  /**
   * Encoded representation of {@link QuadraticOperationCost}.
   *
   * @see {@link QuadraticOperationCost} for the schema that checks fields such as `complexity` and `estimatedTime`
   * @category models
   */
  export interface Encoded {
    readonly complexity: "O(n^2)"
    readonly estimatedTime: Duration.Duration
    readonly memoryCost: number
    readonly tokenCost: number
  }
}

/**
 * Cost of a graph operation
 *
 * **Details**
 *
 * `scale` multiplies a per-node cost over a node count: time by the complexity class (1, n, n log2 n or n squared),
 * memory and tokens by the node count.
 *
 * **Example** (Scale a linear cost)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { LinearOperationCost, OperationCost } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * const cost = LinearOperationCost.make({ estimatedTime: Duration.millis(2), memoryCost: 1, tokenCost: 0 })
 * Duration.toMillis(OperationCost.scale(cost, 3).estimatedTime)
 * // => 6
 * ```
 *
 * @see {@link OperationCost.Encoded} for the input alternatives including `ConstantOperationCost.Encoded` and `LinearOperationCost.Encoded`
 * @category models
 */
export const OperationCost = S.Union([
  ConstantOperationCost,
  LinearOperationCost,
  LinearithmicOperationCost,
  QuadraticOperationCost
]).pipe(
  S.toTaggedUnion("complexity"),
  withStatics((schema) => {
    const scale: {
      (cost: OperationCost, nodeCount: number): OperationCost
      (nodeCount: number): (cost: OperationCost) => OperationCost
    } = dual(2, (cost: OperationCost, nodeCount: number): OperationCost => {
      const fields = (timeMultiplier: number) => ({
        estimatedTime: Duration.times(cost.estimatedTime, timeMultiplier),
        memoryCost: cost.memoryCost * nodeCount,
        tokenCost: cost.tokenCost * nodeCount
      })
      return schema.match(cost, {
        "O(1)": (c): OperationCost => ConstantOperationCost.make(Struct.assign(c, fields(1))),
        "O(n)": (c): OperationCost => LinearOperationCost.make(Struct.assign(c, fields(nodeCount))),
        "O(n log n)": (c): OperationCost =>
          LinearithmicOperationCost.make(Struct.assign(c, fields(nodeCount * Math.log2(nodeCount)))),
        "O(n^2)": (c): OperationCost => QuadraticOperationCost.make(Struct.assign(c, fields(nodeCount * nodeCount)))
      })
    })

    return {
      zero: (): OperationCost =>
        ConstantOperationCost.make({ estimatedTime: Duration.zero, memoryCost: 0, tokenCost: 0 }),
      scale
    }
  }),
  $I.annotate("OperationCost", { description: "Cost of a graph operation" })
)

export type OperationCost = typeof OperationCost.Type

export declare namespace OperationCost {
  /**
   * Encoded representation of {@link OperationCost}.
   *
   * @see {@link OperationCost} for the schema that distinguishes the cases including `ConstantOperationCost.Encoded` and `LinearOperationCost.Encoded`
   * @category models
   */
  export type Encoded =
    | ConstantOperationCost.Encoded
    | LinearOperationCost.Encoded
    | LinearithmicOperationCost.Encoded
    | QuadraticOperationCost.Encoded
}

/**
 * Result of validating that an operation can be applied
 *
 * **Example** (Read a passing validation)
 *
 * ```ts
 * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ValidationResult.valid().valid
 * // => true
 * ```
 *
 * @see {@link ValidationResult.Encoded} for fields such as `errors` and `valid`
 * @category models
 */
export class ValidationResult extends S.Opaque<ValidationResult, { readonly brand: unique symbol }>()(
  S.Struct({
    errors: S.Array(S.String).annotateKey({ description: "Why the operation cannot apply." }),
    valid: S.Boolean.annotateKey({ description: "Whether the operation can apply." }),
    warnings: S.Array(S.String).annotateKey({ description: "What may go wrong when it applies." })
  }).pipe(
    $I.annotate("ValidationResult", {
      description: "Result of validating that an operation can be applied"
    })
  )
) {
  /**
   * A passing validation with no errors or warnings.
   *
   * **Example** (Pass a validation)
   *
   * ```ts
   * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ValidationResult.valid().errors
   * // => []
   * ```
   *
   * @category constructors
   */
  static readonly valid = (): ValidationResult =>
    ValidationResult.make({ errors: A.empty<string>(), valid: true, warnings: A.empty<string>() })

  /**
   * A failing validation with its errors.
   *
   * **Example** (Fail a validation)
   *
   * ```ts
   * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ValidationResult.invalid(["empty text"]).valid
   * // => false
   * ```
   *
   * @category constructors
   */
  static readonly invalid = (errors: ReadonlyArray<string>): ValidationResult =>
    ValidationResult.make({ errors, valid: false, warnings: A.empty<string>() })

  /**
   * Append warnings to a validation result.
   *
   * **Example** (Add a warning)
   *
   * ```ts
   * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ValidationResult.withWarnings(ValidationResult.valid(), ["slow"]).warnings
   * // => ["slow"]
   * ```
   *
   * @category combinators
   */
  static readonly withWarnings: {
    /**
     * Data-first: the result, then the warnings.
     *
     * **Example** (Add a warning to a result)
     *
     * ```ts
     * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
     *
     * ValidationResult.withWarnings(ValidationResult.invalid(["empty"]), ["slow"]).warnings
     * // => ["slow"]
     * ```
     */
    (result: ValidationResult, warnings: ReadonlyArray<string>): ValidationResult
    /**
     * Data-last: the warnings first, the result applied last.
     *
     * **Example** (Add a warning in a pipe)
     *
     * ```ts
     * import { ValidationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
     *
     * ValidationResult.withWarnings(["slow"])(ValidationResult.valid()).warnings
     * // => ["slow"]
     * ```
     */
    (warnings: ReadonlyArray<string>): (result: ValidationResult) => ValidationResult
  } = dual(2, (result: ValidationResult, warnings: ReadonlyArray<string>): ValidationResult =>
    ValidationResult.make(Struct.assign(result, { warnings: A.appendAll(result.warnings, warnings) }))
  )
}

export declare namespace ValidationResult {
  /**
   * Encoded representation of {@link ValidationResult}.
   *
   * @see {@link ValidationResult} for the schema that checks fields such as `errors` and `valid`
   * @category models
   */
  export interface Encoded {
    readonly errors: ReadonlyArray<string>
    readonly valid: boolean
    readonly warnings: ReadonlyArray<string>
  }
}

/**
 * Graph operation category vocabulary.
 *
 * **Example** (Name a transformation)
 *
 * ```ts
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * OperationCategory.Enum.Transformation
 * // => "Transformation"
 * ```
 *
 * @see {@link OperationCategory.Encoded} for the input alternatives including `"Transformation"` and `"Expansion"`
 * @category models
 */
export const OperationCategory = LiteralKit([
  "Transformation",
  "Expansion",
  "Aggregation",
  "Filtering",
  "Composition",
  "Llm"
]).pipe($I.annotate("OperationCategory", { description: "Graph operation category vocabulary." }))

export type OperationCategory = typeof OperationCategory.Type

export declare namespace OperationCategory {
  /**
   * Encoded representation of {@link OperationCategory}.
   *
   * @see {@link OperationCategory} for the schema that distinguishes the cases including `"Transformation"` and `"Expansion"`
   * @category models
   */
  export type Encoded = "Transformation" | "Expansion" | "Aggregation" | "Filtering" | "Composition" | "Llm"
}

/**
 * Options controlling a single execution.
 *
 * **Details**
 *
 * An omitted option takes its default: caching on, the sequential strategy, no timeout and no tracing.
 *
 * **Example** (Read the default options)
 *
 * ```ts
 * import { ExecutionOptions } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ExecutionOptions.default().strategy._tag
 * // => "Sequential"
 * ```
 *
 * @see {@link ExecutionOptions.Encoded} for fields such as `cache` and `strategy`
 * @see {@link ExecutionStrategy} for the available ways to run an operation
 * @category models
 */
export class ExecutionOptions extends S.Opaque<ExecutionOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    cache: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true)),
      S.annotateKey({ description: "Whether results are read from and written to the result store." })
    ),
    strategy: ExecutionStrategy.pipe(
      S.withConstructorDefault(Effect.succeed(ExecutionStrategy.Sequential)),
      S.withDecodingDefaultTypeKey(Effect.succeed(ExecutionStrategy.Sequential)),
      S.annotateKey({ description: "How the operation runs across the leaves." })
    ),
    timeout: S.Option(S.Duration).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.annotateKey({ description: "How long one node may take, when limited." })
    ),
    trace: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Whether the execution is traced." })
    )
  }).pipe($I.annotate("ExecutionOptions", { description: "Options controlling a single execution." }))
) {
  /**
   * The default options.
   *
   * **Example** (Read the default cache setting)
   *
   * ```ts
   * import { ExecutionOptions } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ExecutionOptions.default().cache
   * // => true
   * ```
   *
   * @category constructors
   */
  static readonly default = (): ExecutionOptions => ExecutionOptions.make({})

  /**
   * Options that run one node at a time.
   *
   * **Example** (Run sequentially)
   *
   * ```ts
   * import { ExecutionOptions } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ExecutionOptions.sequential().strategy._tag
   * // => "Sequential"
   * ```
   *
   * @category constructors
   */
  static readonly sequential = (): ExecutionOptions =>
    ExecutionOptions.make({ strategy: ExecutionStrategy.cases.Sequential.make({}) })

  /**
   * Options that run the given number of nodes at once.
   *
   * **Example** (Run four at once)
   *
   * ```ts
   * import { ExecutionOptions } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * ExecutionOptions.parallel(4).strategy._tag
   * // => "Parallel"
   * ```
   *
   * @category constructors
   */
  static readonly parallel = (concurrency: number): ExecutionOptions =>
    ExecutionOptions.make({ strategy: ExecutionStrategy.Parallel(concurrency) })
}

export declare namespace ExecutionOptions {
  /**
   * Encoded representation of {@link ExecutionOptions}.
   *
   * @see {@link ExecutionOptions} for the schema that checks fields such as `cache` and `strategy`
   * @category models
   */
  export interface Encoded {
    readonly cache?: boolean
    readonly strategy?: ExecutionStrategy.Encoded
    readonly timeout?: O.Option<Duration.Duration>
    readonly trace?: boolean
  }
}

/**
 * Unique identifier for one execution.
 *
 * **Example** (Brand an execution id)
 *
 * ```ts
 * import { ExecutionId } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * ExecutionId.make("exec-1")
 * // => "exec-1"
 * ```
 *
 * @see {@link ExecutionId.Encoded} for the execution id supplied as a string
 * @category models
 */
export const ExecutionId = S.String.pipe(
  S.brand("ExecutionId"),
  $I.annotate("ExecutionId", { description: "Unique identifier for one execution." })
)

export type ExecutionId = typeof ExecutionId.Type

export declare namespace ExecutionId {
  /**
   * Encoded representation of {@link ExecutionId}.
   *
   * @see {@link ExecutionId} for the schema that checks the execution id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Generate a fresh execution id from the clock and the random service.
 *
 * **Example** (Generate an execution id)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 * import { generateExecutionId } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * const id = Effect.runSync(generateExecutionId)
 * Str.startsWith("exec-")(id)
 * // => true
 * ```
 *
 * @category constructors
 */
export const generateExecutionId: Effect.Effect<ExecutionId> = Effect.zipWith(
  Clock.currentTimeMillis,
  Random.nextInt,
  (ms, rand) => ExecutionId.make(`exec-${ms}-${rand}`)
)

/**
 * The outcome of one execution: the new nodes, the per-node errors, the metrics and when it finished.
 *
 * @category models
 */
export interface OperationResult<B, E> {
  readonly errors: ReadonlyArray<E>
  readonly executionId: ExecutionId
  readonly metrics: ExecutionMetrics
  readonly newNodes: ReadonlyArray<GraphNode<B>>
  readonly originalGraph: unknown
  readonly timestamp: number
}

/**
 * Build an operation result, stamped with the current time.
 *
 * **Example** (Build an empty result)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ExecutionId, ExecutionMetrics, makeOperationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * const result = Effect.runSync(
 *   makeOperationResult(ExecutionId.make("exec-1"), {
 *     errors: [],
 *     metrics: ExecutionMetrics.empty(),
 *     newNodes: [],
 *     originalGraph: null
 *   })
 * )
 * result.executionId
 * // => "exec-1"
 * ```
 *
 * @category constructors
 */
export const makeOperationResult: {
  /**
   * Data-first: the execution id, then the result's parts.
   *
   * **Example** (Build a result with no nodes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ExecutionId, ExecutionMetrics, makeOperationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * Effect.runSync(
   *   makeOperationResult(ExecutionId.make("exec-1"), {
   *     errors: [],
   *     metrics: ExecutionMetrics.empty(),
   *     newNodes: [],
   *     originalGraph: null
   *   })
   * ).newNodes
   * // => []
   * ```
   */
  <B, E>(
    executionId: ExecutionId,
    options: {
      readonly originalGraph: unknown
      readonly newNodes: ReadonlyArray<GraphNode<B>>
      readonly errors: ReadonlyArray<E>
      readonly metrics: ExecutionMetrics
    }
  ): Effect.Effect<OperationResult<B, E>>
  /**
   * Data-last: the result's parts first, the execution id applied last.
   *
   * **Example** (Build a result in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ExecutionId, ExecutionMetrics, makeOperationResult } from "@beep/nlp-processing/Graph/GraphOperations/Types"
   *
   * Effect.runSync(
   *   makeOperationResult({ errors: [], metrics: ExecutionMetrics.empty(), newNodes: [], originalGraph: null })(
   *     ExecutionId.make("exec-1")
   *   )
   * ).errors
   * // => []
   * ```
   */
  <B, E>(options: {
    readonly originalGraph: unknown
    readonly newNodes: ReadonlyArray<GraphNode<B>>
    readonly errors: ReadonlyArray<E>
    readonly metrics: ExecutionMetrics
  }): (executionId: ExecutionId) => Effect.Effect<OperationResult<B, E>>
} = dual(
  2,
  <B, E>(
    executionId: ExecutionId,
    options: {
      readonly originalGraph: unknown
      readonly newNodes: ReadonlyArray<GraphNode<B>>
      readonly errors: ReadonlyArray<E>
      readonly metrics: ExecutionMetrics
    }
  ): Effect.Effect<OperationResult<B, E>> =>
    Effect.map(Clock.currentTimeMillis, (timestamp): OperationResult<B, E> => ({
      errors: options.errors,
      executionId,
      metrics: options.metrics,
      newNodes: options.newNodes,
      originalGraph: options.originalGraph,
      timestamp
    }))
)
