/**
 * Every event an upload folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import * as UploadBegun from "./UploadBegun.event.ts"
import * as UploadDiscarded from "./UploadDiscarded.event.ts"
import * as UploadExpired from "./UploadExpired.event.ts"
import * as UploadFinished from "./UploadFinished.event.ts"

/**
 * An event an upload folds: its beginning, or one of the three ways it ends
 *
 * **Details**
 *
 * The cases are told apart by `_tag`: `UploadEvent.guards.UploadBegun`, `UploadEvent.guards.UploadFinished`,
 * `UploadEvent.guards.UploadDiscarded` and `UploadEvent.guards.UploadExpired`.
 *
 * @see {@link UploadEvent.Encoded} for the cases tagged `UploadBegun` and `UploadFinished` among others
 * @category models
 */
export const UploadEvent = S.Union([
  UploadBegun.Event,
  UploadFinished.Event,
  UploadDiscarded.Event,
  UploadExpired.Event
]).pipe(
  $I.annotate("UploadEvent", {
    description: "An event an upload folds: its beginning, or one of the three ways it ends"
  }),
  S.toTaggedUnion("_tag")
)
export type UploadEvent = typeof UploadEvent.Type
export declare namespace UploadEvent {
  /**
   * The `UploadEvent` shape as it is encoded.
   *
   * @see {@link UploadEvent} for the schema that checks the cases tagged `UploadBegun` and `UploadFinished` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "UploadBegun"
        readonly organizationId: string
        readonly by: string
        readonly rows: number
        readonly pieces: number
      }
    | { readonly _tag: "UploadFinished"; readonly by: string }
    | { readonly _tag: "UploadDiscarded"; readonly by: string }
    | { readonly _tag: "UploadExpired"; readonly organizationId: string }
}
