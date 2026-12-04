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
   * @category models
   */
  export type Encoded = "Read" | "Save"
}
