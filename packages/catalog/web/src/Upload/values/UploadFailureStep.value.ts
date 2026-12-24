/**
 * The stage of an upload where reading or saving failed.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Reading the file or saving its rows
 *
 * @see {@link UploadFailureStep.Encoded} for the input alternatives `"Read"` and `"Save"`
 * @category models
 */
export const UploadFailureStep = LiteralKit(["Read", "Save"]).pipe(
  $I.annotate("UploadFailureStep", {
    description: "Reading the file or saving its rows"
  })
)
export type UploadFailureStep = typeof UploadFailureStep.Type
export declare namespace UploadFailureStep {
  /**
   * The step named in a failure reported to the caller.
   *
   * @see {@link UploadFailureStep} for the schema that distinguishes the cases `"Read"` and `"Save"`
   * @category models
   */
  export type Encoded = "Read" | "Save"
}
