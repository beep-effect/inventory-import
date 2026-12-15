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
 * An upload became an import
 *
 * **Details**
 *
 * Recorded by the staging decision, in the same write as the import's `ImportStaged`: both or neither.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "UploadFinished",
  {
    by: S.String.pipe(S.annotateKey({ description: "The member who finished it" }))
  },
  $I.named("UploadFinished", { description: "An upload became an import" })
) {
  static readonly is = S.is(this)
}

/**
 * Ends an upload in flight as `Finished`, keeping whose it was. Any other state stays as it is.
 *
 * **Example** (Finish an upload)
 *
 * ```ts
 * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
 * import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"
 *
 * const uploading = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 120, pieces: 2 })
 * const after = UploadFinished.evolve(uploading, UploadFinished.Event.make({ by: "ana" }))
 *
 * after.status // => "Finished"
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: UploadState.State, _: Event): UploadState.State =>
  UploadState.guards.Uploading(s) ? UploadState.Finished.make({ organizationId: s.organizationId, by: s.by }) : s
)
