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
 * A caller can keep the chosen file for Continue until it receives this outcome.
 *
 * @category models
 */
export const UploadEnd = S.TaggedUnion({
  Arrived: {},
  Cancelled: {},
  Refused: {},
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
   * The outcome sent to the caller, with the failed step when the upload fails.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Arrived" }
    | { readonly _tag: "Cancelled" }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Failed"; readonly step: UploadFailureStep.Encoded }
    | { readonly _tag: "Outdated" }
}
