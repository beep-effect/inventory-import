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
 * An unfinished upload ended at its deadline
 *
 * **Details**
 *
 * It names no one: nobody pressed anything. It carries the upload's organization, so the batch that deletes the
 * upload's pieces is scoped by it without another read.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "UploadExpired",
  {
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the upload was begun in" }))
  },
  $I.named("UploadExpired", { description: "An unfinished upload ended at its deadline" })
) {
  static readonly is = S.is(this)
}

/**
 * Ends an upload in flight as `Expired`, keeping whose it was. Any other state stays as it is.
 *
 * **Example** (Expire an upload)
 *
 * ```ts
 * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
 * import * as UploadExpired from "@inventory/catalog-domain/Upload/events/UploadExpired.event"
 *
 * const uploading = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 120, pieces: 2 })
 * const after = UploadExpired.evolve(uploading, UploadExpired.Event.make({ organizationId: "org-1" }))
 *
 * after.status // => "Expired"
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: UploadState.State, _: Event): UploadState.State =>
  UploadState.guards.Uploading(s) ? UploadState.Expired.make({ organizationId: s.organizationId, by: s.by }) : s
)
