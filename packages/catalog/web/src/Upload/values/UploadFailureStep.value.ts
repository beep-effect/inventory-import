/**
 * The stage of an upload where reading or saving failed.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** The step where an upload failed. */
export const UploadFailureStep = LiteralKit(["Read", "Save"]).annotate({
  identifier: "UploadFailureStep",
  description: "Reading the file or saving its rows"
})
/** The decoded upload failure step. */
export type UploadFailureStep = typeof UploadFailureStep.Type
export declare namespace UploadFailureStep {
  export type Encoded = "Read" | "Save"
}
