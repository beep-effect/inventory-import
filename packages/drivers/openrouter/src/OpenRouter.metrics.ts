/**
 * What the driver measures of a model call: how each call ended, the tokens it used and what it cost, by the model
 * asked. `ask` writes on them where it logs the call's one line.
 * The one thing a reader must not break: the model is the one configured, a small set; never the prompt or a row.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Model calls ended, by `gen_ai.request.model`, `app.outcome` (Ok or Refused) and, for an answer, `app.ai.fallback`.
 * A call that did not answer carries `error.type`, the trouble it ended in.
 *
 * @category constants
 */
export const modelCalls = Metric.counter("gen_ai_calls", {
  description: "Model calls ended, by the model asked, how it ended and whether a fallback answered",
  incremental: true
})

/**
 * Tokens the provider reported, by `gen_ai.request.model` and `app.ai.fallback`, split by `gen_ai.token.type` (input or output).
 *
 * @category constants
 */
export const modelTokens = Metric.counter("gen_ai_tokens", {
  description: "Tokens the provider reported, by the model asked, fallback and input or output",
  incremental: true
})

/**
 * What the provider said the answers cost, in millionths of a US dollar, by `gen_ai.request.model` and `app.ai.fallback`.
 *
 * @category constants
 */
export const modelCost = Metric.counter("gen_ai_cost_micro_usd", {
  description: "Cost the provider reported, in millionths of a US dollar, by the model asked and fallback",
  incremental: true
})
