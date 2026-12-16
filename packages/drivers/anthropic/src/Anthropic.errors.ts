/**
 * The failure the Anthropic driver raises at its edge: one error for every provider, plan or configuration failure of
 * a repair call.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Technical Anthropic driver failure raised while running repair helper calls.
 *
 * **Details**
 *
 * A provider failure, an exhausted retry plan and a missing configuration all become this one error, so a repair
 * caller handles one shape. `operation` names the helper that failed.
 *
 * **Example** (Making a repair failure)
 *
 * ```ts
 * import { RepairError } from "@beep/anthropic/AnthropicError"
 *
 * const error = RepairError.make({ message: "repair call failed", operation: "generate_tool_json" })
 * error.operation
 * // => "generate_tool_json"
 * ```
 *
 * @see {@link RepairError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class RepairError extends S.TaggedError<RepairError, { readonly brand: unique symbol }>($I.id("RepairError"))(
  "RepairError",
  {
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "What went wrong in the repair helper" })),
    operation: S.NonEmptyString.pipe(S.annotateKey({ description: "The repair helper operation that failed" }))
  },
  {
    description: "Technical Anthropic driver failure raised while running repair helper calls."
  }
) {
  static readonly equivalence = S.toEquivalence(RepairError)
  static readonly encodeEffect = S.encodeEffect(RepairError)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(RepairError)
}

export declare namespace RepairError {
  /**
   * Encoded representation of {@link RepairError}.
   *
   * @see {@link RepairError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RepairError"
    readonly message: string
    readonly operation: string
  }
}
