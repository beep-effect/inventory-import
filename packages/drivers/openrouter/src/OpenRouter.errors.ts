/**
 * The one way a model call fails through this driver, as one of the five troubles a product can word.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { ModelTrouble } from "./OpenRouter.schema.ts"
import { Trouble } from "./OpenRouter.schema.ts"
import { $OpenrouterId } from "./internal/identity.ts"

const $I = $OpenrouterId.create("OpenRouterError")

/**
 * No model could answer. `trouble` says which kind; `retryable` whether trying again later may help. The provider's
 * own text went to the log, never into this error.
 *
 * @category errors
 */
export class ModelUnavailable extends S.TaggedError<ModelUnavailable, { readonly brand: unique symbol }>(
  $I`ModelUnavailable`
)(
  "ModelUnavailable",
  Trouble.fields,
  $I.annoteError<ModelUnavailable>("ModelUnavailable", { description: "No model could answer" })
) {}

/**
 * `ModelUnavailable` on the wire.
 *
 * @category errors
 */
export declare namespace ModelUnavailable {
  export interface Encoded {
    readonly _tag: "ModelUnavailable"
    readonly trouble: ModelTrouble.Encoded
    readonly retryable: boolean
  }
}
