/**
 * What the package says on its spans: the registry's keys for an attributed operation run and a cache lookup, and
 * the words a cache lookup ends in.
 *
 * **Details**
 *
 * Every key is one of `SpanKey` of `@beep/observability/Keys`, written through `@beep/observability/Span`. An
 * attributed run's span, `Operation.run`, carries its operation term, its activity id, how many entities it used and
 * generated, and how it ended. A workflow's span carries its name, its step and `app.outcome`. The package declares
 * no metric: a span's own timing and `app.outcome` say what a run took and how it ended.
 *
 * @packageDocumentation
 */

import type { SpanKey } from "@beep/observability/Keys"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Whether an NLP cache lookup found its entry
 *
 * **Example** (Read a cache result)
 *
 * ```ts
 * import { NlpCacheResult } from "@beep/nlp-processing/NlpProcessingInstruments"
 *
 * NlpCacheResult.Enum.Hit
 * // => "Hit"
 * ```
 *
 * @see {@link NlpCacheResult.Encoded} for the input alternatives `"Hit"` and `"Miss"`
 * @category models
 */
export const NlpCacheResult = LiteralKit(["Hit", "Miss"]).pipe(
  $I.annotate("NlpCacheResult", { description: "Whether an NLP cache lookup found its entry" })
)

export type NlpCacheResult = typeof NlpCacheResult.Type

export declare namespace NlpCacheResult {
  /**
   * The cache result as it is written on a span.
   *
   * @see {@link NlpCacheResult} for the schema that distinguishes the cases `"Hit"` and `"Miss"`
   * @category models
   */
  export type Encoded = "Hit" | "Miss"
}

/**
 * The key carrying how a workflow ended: `Ok`, `Refused`, `Defect` or `Interrupted`.
 *
 * @category constants
 */
export const OutcomeAttribute = "app.outcome" satisfies SpanKey

/**
 * The key carrying a cache lookup's {@link NlpCacheResult}.
 *
 * @category constants
 */
export const CacheResultAttribute = "app.nlp.cache" satisfies SpanKey

/**
 * The key carrying whether a primary backend failed and the secondary answered.
 *
 * @category constants
 */
export const FallbackAttribute = "app.nlp.fallback" satisfies SpanKey

/**
 * The key carrying the registry IRI of the operation term an attributed run ran.
 *
 * @category constants
 */
export const OperationTermAttribute = "app.activity.operation" satisfies SpanKey

/**
 * The key carrying the id of an attributed run's activity record.
 *
 * @category constants
 */
export const ActivityIdAttribute = "app.activity.id" satisfies SpanKey

/**
 * The key carrying how many entities an attributed run used.
 *
 * @category constants
 */
export const ActivityUsedCountAttribute = "app.activity.used" satisfies SpanKey

/**
 * The key carrying how many entities an attributed run generated.
 *
 * @category constants
 */
export const ActivityGeneratedCountAttribute = "app.activity.generated" satisfies SpanKey

/**
 * The key carrying how an attributed run ended.
 *
 * @category constants
 */
export const ActivityOutcomeAttribute = "app.activity.outcome" satisfies SpanKey

/**
 * Every key the package writes on a span: a workflow's name and step, a cache lookup's result, a fallback, and an
 * attributed run's five keys.
 *
 * @category constants
 */
export const NlpSpanKeys: ReadonlyArray<SpanKey> = [
  "app.nlp.workflow",
  "app.nlp.operation",
  CacheResultAttribute,
  FallbackAttribute,
  OperationTermAttribute,
  ActivityIdAttribute,
  ActivityUsedCountAttribute,
  ActivityGeneratedCountAttribute,
  ActivityOutcomeAttribute
]
