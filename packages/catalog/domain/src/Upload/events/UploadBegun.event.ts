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
 * A member began an upload
 *
 * **Details**
 *
 * It says whose the upload is, and what the browser announced: how many rows the file has and in how many pieces they
 * travel. The deadline of every unfinished upload is counted from this event.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "UploadBegun",
  {
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the upload was begun in" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who began it" })),
    rows: S.Natural.pipe(S.annotateKey({ description: "How many rows the browser said the file has" })),
    pieces: S.Natural.pipe(S.annotateKey({ description: "In how many pieces the rows travel" }))
  },
  $I.named("UploadBegun", { description: "A member began an upload" })
) {
  static readonly is = S.is(this)
}

/**
 * Makes an upload in flight of what the event says: its organization, its starter, its rows and its pieces.
 *
 * **Gotchas**
 *
 * It does not read the state before: `BeginUpload` refuses an upload that was begun already, so only an unbegun one
 * reaches it.
 *
 * **Example** (Begin an upload)
 *
 * ```ts
 * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
 * import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
 *
 * const begun = UploadBegun.Event.make({ organizationId: "org-1", by: "ana", rows: 120, pieces: 2 })
 * const after = UploadBegun.evolve(UploadState.Unbegun.make({}), begun)
 *
 * after.status // => "Uploading"
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((_: UploadState.State, e: Event): UploadState.State =>
  UploadState.Uploading.make({ organizationId: e.organizationId, by: e.by, rows: e.rows, pieces: e.pieces })
)
