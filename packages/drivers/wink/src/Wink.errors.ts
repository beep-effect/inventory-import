/**
 * The failures of the wink runtime: creating or reading the engine, tokenizing a text, and learning custom entities,
 * and the union a caller catches them by.
 *
 * **Details**
 *
 * Each failure keeps the operation that failed and the cause it raised; two failures are compared without their
 * causes.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

const renderCause = (cause: unknown): string => Inspectable.toStringUnknown(cause)

const causeField = (description: string) =>
  S.Defect({ includeStack: true }).pipe(S.annotateKey({ description }), S.overrideToEquivalence(alwaysEquivalent))

const optionalText = (description: string) =>
  S.String.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))

/**
 * What a tokenization failure says about the text it read.
 *
 * @category models
 */
export interface WinkTokenizationErrorOptions {
  /** The text the failed read was given. */
  readonly text?: string | undefined
}

/**
 * What an entity failure says about the entity group it learned.
 *
 * @category models
 */
export interface WinkEntityErrorOptions {
  /** The name of the entity group the failed learning was given. */
  readonly entityName?: string | undefined
}

/**
 * Failure raised while creating or accessing the wink-nlp runtime.
 *
 * @see {@link WinkEngineError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class WinkEngineError extends S.TaggedError<WinkEngineError, { readonly brand: unique symbol }>(
  $I.id("WinkEngineError")
)(
  "WinkEngineError",
  {
    cause: causeField("The failure the runtime raised."),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered." })),
    operation: S.String.pipe(S.annotateKey({ description: "The runtime operation that failed." }))
  },
  { description: "Failure raised while creating or accessing the wink-nlp runtime." }
) {
  /** The failure of one runtime operation, its message rendering the cause. */
  static readonly equivalence = S.toEquivalence(WinkEngineError)

  /** Whether a value is the failure of one runtime operation. */
  static readonly is = S.is(WinkEngineError)

  /**
   * Make the failure of one runtime operation from the cause it raised.
   *
   * @category constructors
   */
  static readonly fromCause: {
    /**
     * Data-last: the operation first, for a `catch` handler.
     *
     * **Example** (Name the operation, then the cause)
     *
     * ```ts
     * import { WinkEngineError } from "@beep/wink/WinkError"
     *
     * WinkEngineError.fromCause("initialize")("missing model").message
     * // => "Wink runtime initialize failed: missing model"
     * ```
     */
    (operation: string): (cause: unknown) => WinkEngineError
    /**
     * Data-first: the cause and the operation.
     *
     * **Example** (A runtime that would not start)
     *
     * ```ts
     * import { WinkEngineError } from "@beep/wink/WinkError"
     *
     * WinkEngineError.fromCause("missing model", "initialize").operation
     * // => "initialize"
     * ```
     */
    (cause: unknown, operation: string): WinkEngineError
  } = dual(2, (cause: unknown, operation: string): WinkEngineError =>
    WinkEngineError.make({ cause, message: `Wink runtime ${operation} failed: ${renderCause(cause)}`, operation })
  )
}

export declare namespace WinkEngineError {
  /**
   * Encoded representation of {@link WinkEngineError}.
   *
   * @see {@link WinkEngineError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkEngineError"
    readonly cause: S.Json
    readonly message: string
    readonly operation: string
  }
}

/**
 * Failure raised while tokenizing text with wink-nlp.
 *
 * @see {@link WinkTokenizationError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class WinkTokenizationError extends S.TaggedError<WinkTokenizationError, { readonly brand: unique symbol }>(
  $I.id("WinkTokenizationError")
)(
  "WinkTokenizationError",
  {
    cause: causeField("The failure the tokenizer raised."),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered." })),
    operation: S.String.pipe(S.annotateKey({ description: "The tokenization operation that failed." })),
    text: optionalText("The text the failed read was given, when it is known.")
  },
  { description: "Failure raised while tokenizing text with wink-nlp." }
) {
  /** The failure of one tokenization operation, its message rendering the cause. */
  static readonly equivalence = S.toEquivalence(WinkTokenizationError)

  /**
   * Make the failure of one tokenization operation from the cause it raised and the text it read.
   *
   * @category constructors
   */
  static readonly fromCause: {
    /**
     * Data-last: the operation and its options first, for a `catch` handler.
     *
     * **Example** (Name the operation, then the cause)
     *
     * ```ts
     * import { WinkTokenizationError } from "@beep/wink/WinkError"
     *
     * WinkTokenizationError.fromCause("tokens", { text: "raw text" })("bad input").operation
     * // => "tokens"
     * ```
     */
    (operation: string, options: WinkTokenizationErrorOptions): (cause: unknown) => WinkTokenizationError
    /**
     * Data-first: the cause, the operation and its options.
     *
     * **Example** (A read that failed on a text)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { WinkTokenizationError } from "@beep/wink/WinkError"
     *
     * O.isSome(WinkTokenizationError.fromCause("bad input", "tokens", { text: "raw text" }).text)
     * // => true
     * ```
     */
    (cause: unknown, operation: string, options: WinkTokenizationErrorOptions): WinkTokenizationError
  } = dual(3, (cause: unknown, operation: string, options: WinkTokenizationErrorOptions): WinkTokenizationError =>
    WinkTokenizationError.make({
      cause,
      message: `Wink tokenization ${operation} failed: ${renderCause(cause)}`,
      operation,
      text: O.fromUndefinedOr(options.text)
    })
  )
}

export declare namespace WinkTokenizationError {
  /**
   * Encoded representation of {@link WinkTokenizationError}.
   *
   * @see {@link WinkTokenizationError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkTokenizationError"
    readonly cause: S.Json
    readonly message: string
    readonly operation: string
    readonly text?: string
  }
}

/**
 * Failure raised while learning or managing wink custom entities.
 *
 * @see {@link WinkEntityError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class WinkEntityError extends S.TaggedError<WinkEntityError, { readonly brand: unique symbol }>(
  $I.id("WinkEntityError")
)(
  "WinkEntityError",
  {
    cause: causeField("The failure the entity learner raised."),
    entityName: optionalText("The name of the entity group the failed learning was given, when it is known."),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered." })),
    operation: S.String.pipe(S.annotateKey({ description: "The entity operation that failed." }))
  },
  { description: "Failure raised while learning or managing wink custom entities." }
) {
  /** The failure of one entity operation, its message rendering the cause. */
  static readonly equivalence = S.toEquivalence(WinkEntityError)

  /**
   * Make the failure of one entity operation from the cause it raised and the entity group it learned.
   *
   * @category constructors
   */
  static readonly fromCause: {
    /**
     * Data-last: the operation and its options first, for a `catch` handler.
     *
     * **Example** (Name the operation, then the cause)
     *
     * ```ts
     * import { WinkEntityError } from "@beep/wink/WinkError"
     *
     * WinkEntityError.fromCause("learnCustomEntities", { entityName: "ProductName" })("invalid pattern").operation
     * // => "learnCustomEntities"
     * ```
     */
    (operation: string, options: WinkEntityErrorOptions): (cause: unknown) => WinkEntityError
    /**
     * Data-first: the cause, the operation and its options.
     *
     * **Example** (A learning that failed on a group)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { WinkEntityError } from "@beep/wink/WinkError"
     *
     * const error = WinkEntityError.fromCause("invalid pattern", "learnCustomEntities", { entityName: "ProductName" })
     * O.isSome(error.entityName)
     * // => true
     * ```
     */
    (cause: unknown, operation: string, options: WinkEntityErrorOptions): WinkEntityError
  } = dual(3, (cause: unknown, operation: string, options: WinkEntityErrorOptions): WinkEntityError =>
    WinkEntityError.make({
      cause,
      entityName: O.fromUndefinedOr(options.entityName),
      message: `Wink entity ${operation} failed: ${renderCause(cause)}`,
      operation
    })
  )
}

export declare namespace WinkEntityError {
  /**
   * Encoded representation of {@link WinkEntityError}.
   *
   * @see {@link WinkEntityError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkEntityError"
    readonly cause: S.Json
    readonly entityName?: string
    readonly message: string
    readonly operation: string
  }
}

/**
 * Union of wink runtime errors.
 *
 * **Example** (Recognize a wink failure)
 *
 * ```ts
 * import { WinkEngineError, WinkError } from "@beep/wink/WinkError"
 *
 * WinkError.is(WinkEngineError.fromCause("missing model", "initialize"))
 * // => true
 * ```
 *
 * @see {@link WinkError.Encoded} for the input alternatives including `WinkEngineError.Encoded` and `WinkEntityError.Encoded`
 * @category models
 */
export const WinkError = S.Union([WinkEngineError, WinkEntityError, WinkTokenizationError]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("WinkError", { description: "Union of wink runtime errors." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type WinkError = typeof WinkError.Type

export declare namespace WinkError {
  /**
   * Encoded representation of {@link WinkError}.
   *
   * @see {@link WinkError} for the schema that distinguishes the cases including `WinkEngineError.Encoded` and `WinkEntityError.Encoded`
   * @category models
   */
  export type Encoded = WinkEngineError.Encoded | WinkEntityError.Encoded | WinkTokenizationError.Encoded
}
