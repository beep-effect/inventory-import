/**
 * What the wink driver writes on its spans and logs: one span for each workflow a service or a tool runs, how it
 * ended, and a tool's failure as a structured tool error with one log line.
 *
 * **Details**
 *
 * Every key is the registry's (`SpanKey` of `@beep/observability/Keys`), written through `@beep/observability/Span`;
 * a key holds a workflow's or a tool's name, never the text a run reads.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
import * as Span from "@beep/observability/Span"

import { $I } from "./internal/identity.ts"

/**
 * Options used to observe one wink workflow with a span and its outcome.
 *
 * **Example** (Naming a workflow)
 *
 * ```ts
 * import { WinkWorkflowObservationOptions } from "@beep/wink/WinkObservability"
 *
 * WinkWorkflowObservationOptions.make({ name: "tokenize" }).name
 * // => "tokenize"
 * ```
 *
 * @see {@link WinkWorkflowObservationOptions.Encoded} for the `name` field
 * @category models
 */
export class WinkWorkflowObservationOptions extends S.Opaque<
  WinkWorkflowObservationOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The workflow's name, a word from the driver's fixed set." }))
  }).pipe(
    $I.annotate("WinkWorkflowObservationOptions", {
      description: "Options used to observe one wink workflow with a span and its outcome."
    })
  )
) {}

export declare namespace WinkWorkflowObservationOptions {
  /**
   * Encoded representation of {@link WinkWorkflowObservationOptions}.
   *
   * @see {@link WinkWorkflowObservationOptions} for the schema that checks the `name` field
   * @category models
   */
  export interface Encoded {
    readonly name: string
  }
}

/**
 * Options used to observe a wink-backed AI tool handler.
 *
 * **Example** (Naming a tool and its operation)
 *
 * ```ts
 * import { WinkToolObservationOptions } from "@beep/wink/WinkObservability"
 *
 * WinkToolObservationOptions.make({ operation: "corpus.query", toolName: "QueryCorpus" }).retryable
 * // => false
 * ```
 *
 * @see {@link WinkToolObservationOptions.Encoded} for fields such as `operation` and `retryable`
 * @category models
 */
export class WinkToolObservationOptions extends S.Opaque<
  WinkToolObservationOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    operation: S.String.pipe(S.annotateKey({ description: "The driver operation the tool runs." })),
    retryable: S.Boolean.pipe(
      S.annotateKey({ description: "Whether retrying the same tool call may reasonably succeed." }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    toolName: S.String.pipe(S.annotateKey({ description: "The name of the AI tool." }))
  }).pipe(
    $I.annotate("WinkToolObservationOptions", {
      description: "Options used to observe a wink-backed AI tool handler."
    })
  )
) {}

export declare namespace WinkToolObservationOptions {
  /**
   * Encoded representation of {@link WinkToolObservationOptions}.
   *
   * @see {@link WinkToolObservationOptions} for the schema that checks fields such as `operation` and `retryable`
   * @category models
   */
  export interface Encoded {
    readonly operation: string
    readonly retryable?: boolean
    readonly toolName: string
  }
}

/**
 * The fields a workflow observation is made from.
 *
 * @category models
 */
export type WinkWorkflowObservationInput = (typeof WinkWorkflowObservationOptions)["~type.make.in"]

/**
 * The fields a tool observation is made from; `retryable` may be left out.
 *
 * @category models
 */
export type WinkToolObservationInput = (typeof WinkToolObservationOptions)["~type.make.in"]

/**
 * Names the kind of a failure a tool raised, for the reason of its tool error; none for a failure it does not know.
 *
 * @category models
 */
export type WinkFailureKind = (error: unknown) => O.Option<string>

/**
 * The fields a tool's failures are observed with: a tool observation's, and the function that names a failure's kind.
 *
 * **Details**
 *
 * Without `kindOf` a tool error carries no reason. The toolkit hands in its failure union's own reading
 * (`WinkToolFailure.kindOf` of `@beep/wink/WinkTools`), so a reason is only ever a kind that union holds.
 *
 * @category models
 */
export type WinkToolErrorInput = WinkToolObservationInput & { readonly kindOf?: WinkFailureKind }

/**
 * Runs an effect as one wink workflow: a `Wink.workflow` span named by the workflow, and how it ended.
 *
 * **Details**
 *
 * The span carries the workflow as `app.nlp.workflow` (`wink.` and the name) and the outcome as `app.outcome`, with
 * `error.type` on a failure.
 *
 * @category combinators
 */
export const observeWinkWorkflow: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Observing a workflow in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { observeWinkWorkflow } from "@beep/wink/WinkObservability"
   *
   * Effect.succeed(1).pipe(observeWinkWorkflow({ name: "vectorize" }), Effect.runSync)
   * // => 1
   * ```
   */
  (options: WinkWorkflowObservationInput): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * Data-first: the effect and the options.
   *
   * **Example** (Observing a workflow)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { observeWinkWorkflow } from "@beep/wink/WinkObservability"
   *
   * const task = Effect.succeed("ok")
   * const observed = observeWinkWorkflow(task, { name: "tokenize" })
   * Effect.runSync(observed) // => "ok"
   * ```
   */
  <A, E, R>(effect: Effect.Effect<A, E, R>, options: WinkWorkflowObservationInput): Effect.Effect<A, E, R>
} = dual(
  2,
  <A, E, R>(effect: Effect.Effect<A, E, R>, options: WinkWorkflowObservationInput): Effect.Effect<A, E, R> => {
    const { name } = WinkWorkflowObservationOptions.make(options)
    return effect.pipe(
      Span.before({ "app.nlp.workflow": `wink.${name}` }),
      Span.outcome(),
      Effect.withSpan("Wink.workflow")
    )
  }
)

const messageOf = (error: unknown): string =>
  P.hasProperty(error, "message") && P.isString(error.message) ? error.message : Inspectable.toStringUnknown(error)

/** The kind `kindOf` names for the failure, as the tool error's optional reason; none without a `kindOf`. */
const reasonOf = (input: {
  readonly error: unknown
  readonly kindOf: O.Option<WinkFailureKind>
}): { readonly reason?: string } =>
  input.kindOf.pipe(
    O.flatMap((kind) => kind(input.error)),
    O.match({ onNone: () => ({}), onSome: (reason) => ({ reason }) })
  )

/**
 * An expected wink driver failure as the structured error an AI tool returns.
 *
 * **Details**
 *
 * The message is the failure's own `message` when it has one, else the failure rendered; the reason is the kind
 * `kindOf` names for the failure, and is left out when it names none or no `kindOf` is given.
 *
 * @category constructors
 */
export const makeWinkToolError: {
  /**
   * Data-last: the options first, for a `mapError`.
   *
   * **Example** (Naming the tool, then the failure)
   *
   * ```ts
   * import { makeWinkToolError } from "@beep/wink/WinkObservability"
   *
   * makeWinkToolError({ operation: "corpus.query", toolName: "QueryCorpus" })("Corpus not found").message
   * // => "Corpus not found"
   * ```
   */
  (options: WinkToolErrorInput): (error: unknown) => AiToolError
  /**
   * Data-first: the failure and the options.
   *
   * **Example** (Converting a failure)
   *
   * ```ts
   * import { makeWinkToolError } from "@beep/wink/WinkObservability"
   *
   * makeWinkToolError("Corpus not found", { operation: "corpus.query", toolName: "QueryCorpus" }).toolName
   * // => "QueryCorpus"
   * ```
   */
  (error: unknown, options: WinkToolErrorInput): AiToolError
} = dual(2, (error: unknown, options: WinkToolErrorInput): AiToolError => {
  const { kindOf, ...fields } = options
  const { operation, retryable, toolName } = WinkToolObservationOptions.make(fields)
  return AiToolError.make({
    message: messageOf(error),
    operation,
    ...reasonOf({ error, kindOf: O.fromUndefinedOr(kindOf) }),
    retryable,
    toolName
  })
})

const logToolFailure =
  (options: WinkToolErrorInput) =>
  <E>(cause: Cause.Cause<E>): Effect.Effect<void> =>
    Effect.logWarning("wink tool failed").pipe(
      Span.logAnnotations({
        ...Span.outcomeOf(cause),
        "app.nlp.operation": options.operation,
        "gen_ai.tool.name": options.toolName
      })
    )

/**
 * Turns the failures of a wink-backed tool effect into {@link AiToolError}, with one Warn line for each failure.
 *
 * @category combinators
 */
export const mapWinkToolError: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Mapping failures in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   * import { mapWinkToolError } from "@beep/wink/WinkObservability"
   *
   * const mapped = Effect.fail("bad corpus").pipe(
   *   mapWinkToolError({ operation: "corpus.query", toolName: "QueryCorpus" })
   * )
   * mapped.pipe(Effect.runSyncExit, Exit.isFailure) // => true
   * ```
   */
  (options: WinkToolErrorInput): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, AiToolError, R>
  /**
   * Data-first: the effect and the options.
   *
   * **Example** (Mapping failures)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { mapWinkToolError } from "@beep/wink/WinkObservability"
   *
   * const task = Effect.succeed(3)
   * const observed = mapWinkToolError(task, { operation: "corpus.query", toolName: "QueryCorpus" })
   * Effect.runSync(observed) // => 3
   * ```
   */
  <A, E, R>(effect: Effect.Effect<A, E, R>, options: WinkToolErrorInput): Effect.Effect<A, AiToolError, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, options: WinkToolErrorInput): Effect.Effect<A, AiToolError, R> =>
  effect.pipe(Effect.tapCause(logToolFailure(options)), Effect.mapError(makeWinkToolError(options)))
)

/**
 * Runs a wink-backed AI tool as one workflow named `tool.` and the tool's name, and returns its expected failures as
 * structured tool errors.
 *
 * @category combinators
 */
export const observeWinkTool: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Observing a tool in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { observeWinkTool } from "@beep/wink/WinkObservability"
   *
   * Effect.succeed("ok").pipe(observeWinkTool({ operation: "tokenize", toolName: "Tokenize" }), Effect.runSync)
   * // => "ok"
   * ```
   */
  (options: WinkToolErrorInput): <A, E, R>(handler: Effect.Effect<A, E, R>) => Effect.Effect<A, AiToolError, R>
  /**
   * Data-first: the tool's handler and the options.
   *
   * **Example** (Observing a tool)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { observeWinkTool } from "@beep/wink/WinkObservability"
   *
   * const task = Effect.succeed(2)
   * const observed = observeWinkTool(task, { operation: "tokenize", toolName: "Tokenize" })
   * Effect.runSync(observed) // => 2
   * ```
   */
  <A, E, R>(handler: Effect.Effect<A, E, R>, options: WinkToolErrorInput): Effect.Effect<A, AiToolError, R>
} = dual(2, <A, E, R>(handler: Effect.Effect<A, E, R>, options: WinkToolErrorInput): Effect.Effect<A, AiToolError, R> =>
  handler.pipe(
    Span.before({ "app.nlp.operation": options.operation, "gen_ai.tool.name": options.toolName }),
    observeWinkWorkflow({ name: `tool.${options.toolName}` }),
    mapWinkToolError(options)
  )
)
