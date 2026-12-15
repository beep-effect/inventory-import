/**
 * One event of an upload, and what it makes of an upload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as UploadState from "../Upload.state.ts"

/**
 * A member cancelled their upload
 *
 * **Details**
 *
 * Recorded before the upload's pieces are deleted: the fact first, the rows after.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "UploadDiscarded",
  {
    by: S.String.pipe(S.annotateKey({ description: "The member who cancelled it" }))
  },
  $I.named("UploadDiscarded", { description: "A member cancelled their upload" })
) {
  static readonly is = S.is(this)
}

/**
 * Ends an upload in flight as `Discarded`, keeping whose it was. Any other state stays as it is.
 *
 * **Example** (Cancel an upload)
 *
 * ```ts
 * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
 * import * as UploadDiscarded from "@inventory/catalog-domain/Upload/events/UploadDiscarded.event"
 *
 * const uploading = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 120, pieces: 2 })
 * const after = UploadDiscarded.evolve(uploading, UploadDiscarded.Event.make({ by: "ana" }))
 *
 * after.status // => "Discarded"
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: UploadState.State, _: Event): UploadState.State =>
  UploadState.guards.Uploading(s) ? UploadState.Discarded.make({ organizationId: s.organizationId, by: s.by }) : s
)
