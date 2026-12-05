/**
 * Who answered a result a model may have helped with, in words for the screen. Why a model did not answer is said in
 * the contract's own sentences (`modelSentences`, beside its `AiUnavailable`),
 * which the app installs and the server words its `AiUnavailable` with.
 *
 * @packageDocumentation
 */

import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

const providerName = (provider: string): string => (provider === "openrouter" ? "OpenRouter" : provider)

/**
 * The line under a result that says who produced it: "Answered by anthropic/claude-haiku-5.5 through OpenRouter",
 * "Answered by a fallback model, …", or "Answered by the rules: no AI key is set up."
 *
 * **Example** (Explaining why the rules answered)
 *
 * ```ts
 * import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
 * import { answeredByLine } from "@inventory/catalog-web/Assistant/AnsweredBy.rules"
 *
 * answeredByLine(AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })) // => "Answered by the rules: No AI key is set up."
 * ```
 *
 * @category formatting
 */
export const answeredByLine = (answeredBy: AnsweredBy): string =>
  AnsweredBy.match(answeredBy, {
    Rules: (by) => `Answered by the rules: ${by.reason}`,
    Model: (by) =>
      `Answered by ${by.fallback ? "a fallback model, " : ""}${by.model} through ${providerName(by.provider)}`
  })
