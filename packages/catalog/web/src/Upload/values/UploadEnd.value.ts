/**
 * The outcome reported to the caller when an upload ends.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { UploadFailureStep } from "./UploadFailureStep.value.ts"

/**
 * The outcome reported to the caller when an upload ends
 *
 * **Details**
 *
 * A caller can keep the chosen file for Continue until it receives this outcome. `Refused` is the file's own
 * problem, and `asks` whether the person can still pick another of its sheets; `Rejected` is the server refusing the
 * save for good (a bad request, a missing upload, a role), where asking again gets the same answer; `Failed` is a
 * failure another try may pass (the network, a server error).
 * Its {@link UploadFailureStep} tells the caller whether reading or saving failed.
 *
 * @see {@link UploadEnd.Encoded} for the cases tagged `Arrived` and `Cancelled` among others
 * @category models
 */
export const UploadEnd = S.TaggedUnion({
  Arrived: {},
  Cancelled: {},
  Refused: { asks: S.Boolean.annotateKey({ description: "Whether another sheet of the workbook can be read" }) },
  Rejected: {},
  Failed: { step: UploadFailureStep },
  Outdated: {}
}).pipe(
  $I.annotate("UploadEnd", {
    description: "The outcome reported to the caller when an upload ends"
  })
)
export type UploadEnd = typeof UploadEnd.Type
export declare namespace UploadEnd {
  /**
   * The outcome sent to the caller, with the failed step ({@link UploadFailureStep.Encoded}) on failure.
   *
   * @see {@link UploadEnd} for the schema that checks the cases tagged `Arrived` and `Cancelled` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Arrived" }
    | { readonly _tag: "Cancelled" }
    | { readonly _tag: "Refused"; readonly asks: boolean }
    | { readonly _tag: "Rejected" }
    | { readonly _tag: "Failed"; readonly step: UploadFailureStep.Encoded }
    | { readonly _tag: "Outdated" }
}
