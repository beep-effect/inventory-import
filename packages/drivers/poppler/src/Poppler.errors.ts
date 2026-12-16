/**
 * The typed failure of the Poppler rasterizer: one reason a caller routes on and a sentence free of process detail.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Failure reasons of the Poppler rasterizer, free of process detail.
 *
 * **Details**
 *
 * `EngineUnavailable` is a tool that could not be started, `ProcessFailed` one that exited with a failing status,
 * `TimedOut` one that outlived the configured timeout, and `OutputInvalid` one whose output could not be used.
 *
 * **Example** (Check a failure reason)
 *
 * ```ts
 * import { PopplerErrorReason } from "@beep/poppler/PopplerError"
 *
 * PopplerErrorReason.is.TimedOut("TimedOut") // => true
 * ```
 *
 * @see {@link PopplerErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PopplerErrorReason = LiteralKit(["EngineUnavailable", "ProcessFailed", "TimedOut", "OutputInvalid"]).pipe(
  $I.annotate("PopplerErrorReason", {
    description: "Failure reasons of the Poppler rasterizer, free of process detail."
  })
)

export type PopplerErrorReason = typeof PopplerErrorReason.Type

export declare namespace PopplerErrorReason {
  /**
   * {@link PopplerErrorReason} as it is encoded.
   *
   * @see {@link PopplerErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "EngineUnavailable" | "ProcessFailed" | "TimedOut" | "OutputInvalid"
}

/**
 * Sanitized failure of one Poppler call.
 *
 * **Example** (Build a rasterizer failure)
 *
 * ```ts
 * import { PopplerError } from "@beep/poppler/PopplerError"
 *
 * PopplerError.make({ message: "pdftoppm exited with status 1.", reason: "ProcessFailed" }).reason
 * // => "ProcessFailed"
 * ```
 *
 * @see {@link PopplerError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class PopplerError extends S.TaggedError<PopplerError, { readonly brand: unique symbol }>($I.id("PopplerError"))(
  "PopplerError",
  {
    message: S.String.pipe(S.annotateKey({ description: "What went wrong, in words a caller can show." })),
    reason: PopplerErrorReason.pipe(S.annotateKey({ description: "Why the call failed, for a caller to route on." }))
  },
  { description: "Sanitized failure of one Poppler call." }
) {}

export declare namespace PopplerError {
  /**
   * {@link PopplerError} as it is encoded.
   *
   * @see {@link PopplerError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PopplerError"
    readonly message: string
    readonly reason: PopplerErrorReason.Encoded
  }
}
