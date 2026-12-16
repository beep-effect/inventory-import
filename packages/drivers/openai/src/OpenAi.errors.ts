/**
 * The failures an OpenAI layer or call can end in: a missing or invalid configuration, or an `effect/ai` provider
 * error.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import type * as AiError from "effect/ai/AiError"

/**
 * A failure of the OpenAI driver: a configuration the layer could not read, or a provider error from `effect/ai`.
 *
 * **Details**
 *
 * The driver raises no error of its own; it names the two it passes through so a caller can type its error channel
 * once.
 *
 * @category errors
 */
export type OpenAiError = Config.ConfigError | AiError.AiError
