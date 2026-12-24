/**
 * The failures of graph operations: validation, timeout, operation, structure, storage and execution errors.
 *
 * **Details**
 *
 * Every failure is a tagged error, and {@link GraphOperationError} is their closed union.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"

import { $I } from "../../internal/identity.ts"
import { NodeId } from "../EffectGraph.ts"

/**
 * Raised when a graph operation cannot validly be applied to a node.
 *
 * **Example** (Describe a refused node)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { ValidationError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = ValidationError.make({ errors: ["empty text"], nodeId: NodeId.make("node-1"), operationName: "trim" })
 * error.errors
 * // => ["empty text"]
 * ```
 *
 * @see {@link ValidationError.Encoded} for fields such as `_tag` and `errors`
 * @category errors
 */
export class ValidationError extends S.TaggedError<ValidationError, { readonly brand: unique symbol }>(
  $I.id("ValidationError")
)(
  "ValidationError",
  {
    errors: S.Array(S.String).annotateKey({ description: "Why the operation cannot apply." }),
    nodeId: NodeId.annotateKey({ description: "The node the operation was refused on." }),
    operationName: S.String.annotateKey({ description: "The operation that was refused." })
  },
  { description: "Raised when a graph operation cannot validly be applied to a node." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ValidationError {
  /**
   * Encoded representation of {@link ValidationError}.
   *
   * @see {@link ValidationError} for the schema that checks fields such as `_tag` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ValidationError"
    readonly errors: ReadonlyArray<string>
    readonly nodeId: string
    readonly operationName: string
  }
}

/**
 * Raised when a graph operation exceeds its configured time limit.
 *
 * **Example** (Describe a timed-out node)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { TimeoutError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = TimeoutError.make({ nodeId: NodeId.make("node-1"), operationName: "trim", timeoutMs: 1000 })
 * error.timeoutMs
 * // => 1000
 * ```
 *
 * @see {@link TimeoutError.Encoded} for fields such as `_tag` and `nodeId`
 * @category errors
 */
export class TimeoutError extends S.TaggedError<TimeoutError, { readonly brand: unique symbol }>($I.id("TimeoutError"))(
  "TimeoutError",
  {
    nodeId: NodeId.annotateKey({ description: "The node the operation ran on." }),
    operationName: S.String.annotateKey({ description: "The operation that ran out of time." }),
    timeoutMs: S.Finite.annotateKey({ description: "The time limit, in milliseconds." })
  },
  { description: "Raised when a graph operation exceeds its configured time limit." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace TimeoutError {
  /**
   * Encoded representation of {@link TimeoutError}.
   *
   * @see {@link TimeoutError} for the schema that checks fields such as `_tag` and `nodeId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TimeoutError"
    readonly nodeId: string
    readonly operationName: string
    readonly timeoutMs: number
  }
}

/**
 * Raised when a graph operation fails while being applied to a node.
 *
 * **Details**
 *
 * The cause takes no part in the error's equivalence.
 *
 * **Example** (Wrap a failed step)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 * import { OperationError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = OperationError.make({ cause: "boom", nodeId: NodeId.make("node-1"), operationName: "trim" })
 * error.operationName
 * // => "trim"
 * ```
 *
 * @see {@link OperationError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class OperationError extends S.TaggedError<OperationError, { readonly brand: unique symbol }>(
  $I.id("OperationError")
)(
  "OperationError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.overrideToEquivalence(alwaysEquivalent),
      S.annotateKey({ description: "What made the operation fail." })
    ),
    nodeId: NodeId.annotateKey({ description: "The node the operation ran on." }),
    operationName: S.String.annotateKey({ description: "The operation that failed." })
  },
  { description: "Raised when a graph operation fails while being applied to a node." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace OperationError {
  /**
   * Encoded representation of {@link OperationError}.
   *
   * @see {@link OperationError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OperationError"
    readonly cause: S.Json
    readonly nodeId: string
    readonly operationName: string
  }
}

/**
 * Raised when a graph has an invalid structure for the requested operation.
 *
 * **Example** (Describe a broken graph)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { GraphError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = GraphError.make({ message: "cycle found", nodeId: O.none() })
 * error.message
 * // => "cycle found"
 * ```
 *
 * @see {@link GraphError.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class GraphError extends S.TaggedError<GraphError, { readonly brand: unique symbol }>($I.id("GraphError"))(
  "GraphError",
  {
    message: S.String.annotateKey({ description: "What is wrong with the graph." }),
    nodeId: NodeId.pipe(S.annotateKey({ description: "The node at fault, when one is." }), S.OptionFromOptionalKey)
  },
  { description: "Raised when a graph has an invalid structure for the requested operation." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace GraphError {
  /**
   * Encoded representation of {@link GraphError}.
   *
   * @see {@link GraphError} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GraphError"
    readonly message: string
    readonly nodeId?: string
  }
}

/**
 * The result-store operation that failed.
 *
 * **Example** (Check a store operation)
 *
 * ```ts
 * import { StorageOperation } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * StorageOperation.is.Store("Store")
 * // => true
 * ```
 *
 * @see {@link StorageOperation.Encoded} for the input alternatives including `"Store"` and `"Retrieve"`
 * @category models
 */
export const StorageOperation = LiteralKit(["Store", "Retrieve", "Delete", "Query"]).pipe(
  $I.annotate("StorageOperation", { description: "The result-store operation that failed." })
)

export type StorageOperation = typeof StorageOperation.Type

export declare namespace StorageOperation {
  /**
   * Encoded representation of {@link StorageOperation}.
   *
   * @see {@link StorageOperation} for the schema that distinguishes the cases including `"Store"` and `"Retrieve"`
   * @category models
   */
  export type Encoded = "Store" | "Retrieve" | "Delete" | "Query"
}

/**
 * Raised when the result store fails to store, retrieve, delete, or query a result.
 *
 * **Example** (Describe a failed store)
 *
 * ```ts
 * import { StorageError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = StorageError.make({ cause: "disk full", operation: "Store" })
 * error.operation
 * // => "Store"
 * ```
 *
 * @see {@link StorageError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class StorageError extends S.TaggedError<StorageError, { readonly brand: unique symbol }>($I.id("StorageError"))(
  "StorageError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.overrideToEquivalence(alwaysEquivalent),
      S.annotateKey({ description: "What made the store fail." })
    ),
    operation: StorageOperation.annotateKey({ description: "The store operation that failed." })
  },
  { description: "Raised when the result store fails to store, retrieve, delete, or query a result." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace StorageError {
  /**
   * Encoded representation of {@link StorageError}.
   *
   * @see {@link StorageError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StorageError"
    readonly cause: S.Json
    readonly operation: StorageOperation.Encoded
  }
}

/**
 * Raised on a general graph-operation execution failure (e.g. an unknown strategy).
 *
 * **Example** (Describe a failed execution)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ExecutionError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * const error = ExecutionError.make({ cause: O.none(), message: "Storage store failed" })
 * error.message
 * // => "Storage store failed"
 * ```
 *
 * @see {@link ExecutionError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class ExecutionError extends S.TaggedError<ExecutionError, { readonly brand: unique symbol }>(
  $I.id("ExecutionError")
)(
  "ExecutionError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.overrideToEquivalence(alwaysEquivalent),
      S.annotateKey({ description: "What made the execution fail, when it is known." }),
      S.OptionFromOptionalKey
    ),
    message: S.String.annotateKey({ description: "What failed." })
  },
  { description: "Raised on a general graph-operation execution failure (e.g. an unknown strategy)." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ExecutionError {
  /**
   * Encoded representation of {@link ExecutionError}.
   *
   * @see {@link ExecutionError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExecutionError"
    readonly cause?: S.Json
    readonly message: string
  }
}

/**
 * A broken invariant of a catalog string operation: its own schema refused a string, which no string can make it do.
 *
 * **Details**
 *
 * Raised only as a defect, where right code rules the failure out. `operation` names the operation that broke; it
 * never carries the text.
 *
 * **Example** (Name the operation that broke)
 *
 * ```ts
 * import { CatalogInvariant } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * CatalogInvariant.make({ operation: "Catalog.trim" }).operation // => "Catalog.trim"
 * ```
 *
 * @see {@link CatalogInvariant.Encoded} for the `_tag` and `operation` fields
 * @category errors
 */
export class CatalogInvariant extends S.TaggedError<CatalogInvariant, { readonly brand: unique symbol }>(
  $I.id("CatalogInvariant")
)(
  "CatalogInvariant",
  { operation: S.String.annotateKey({ description: "The catalog operation whose own schema refused a string." }) },
  {
    description:
      "A broken invariant of a catalog string operation: its own schema refused a string, which no string can make it do."
  }
) {}

export declare namespace CatalogInvariant {
  /**
   * Encoded representation of {@link CatalogInvariant}.
   *
   * @see {@link CatalogInvariant} for the schema that checks the `_tag` and `operation` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CatalogInvariant"
    readonly operation: string
  }
}

/**
 * Union of all graph-operation failures.
 *
 * **Example** (Check a failure)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ExecutionError, GraphOperationError } from "@beep/nlp-processing/Graph/GraphOperations/Errors"
 *
 * GraphOperationError.guards.ExecutionError(ExecutionError.make({ cause: O.none(), message: "failed" }))
 * // => true
 * ```
 *
 * @see {@link GraphOperationError.Encoded} for the input alternatives including `ValidationError.Encoded` and `TimeoutError.Encoded`
 * @category models
 */
export const GraphOperationError = S.Union([
  ValidationError,
  TimeoutError,
  OperationError,
  GraphError,
  StorageError,
  ExecutionError
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("GraphOperationError", { description: "Union of all graph-operation failures." })
)

export type GraphOperationError = typeof GraphOperationError.Type

export declare namespace GraphOperationError {
  /**
   * Encoded representation of {@link GraphOperationError}.
   *
   * @see {@link GraphOperationError} for the schema that distinguishes the cases including `ValidationError.Encoded` and `TimeoutError.Encoded`
   * @category models
   */
  export type Encoded =
    | ValidationError.Encoded
    | TimeoutError.Encoded
    | OperationError.Encoded
    | GraphError.Encoded
    | StorageError.Encoded
    | ExecutionError.Encoded
}
