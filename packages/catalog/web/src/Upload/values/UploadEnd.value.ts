/**
 * The outcome reported to the caller when an upload ends.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { UploadFailureStep } from "./UploadFailureStep.value.ts"

/** How an upload ended, for a caller that keeps something until it does (the chosen file, for Continue). */
export const UploadEnd = S.TaggedUnion({
  Arrived: {},
  Cancelled: {},
  Refused: {},
  Failed: { step: UploadFailureStep },
  Outdated: {}
}).annotate({
  identifier: "UploadEnd",
  description: "The outcome reported to the caller when an upload ends"
})
/** The decoded upload outcome. */
export type UploadEnd = typeof UploadEnd.Type
export declare namespace UploadEnd {
  /** The outcome sent to the caller, with the failed step when the upload fails. */
  export type Encoded =
    | { readonly _tag: "Arrived" }
    | { readonly _tag: "Cancelled" }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Failed"; readonly step: UploadFailureStep.Encoded }
    | { readonly _tag: "Outdated" }
}
