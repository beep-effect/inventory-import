/**
 * How the upload endpoints record an upload's beginning and its cancelling in the catalog's model, as the signed-in
 * person, before they write or delete its pieces. The one thing not to break: the fact is recorded first and the rows
 * follow, so a piece is never stored for an upload the model does not know.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * The two facts of an upload a person's request records before its rows change.
 *
 * @category services
 */
export interface UploadCommandsShape {
  /**
   * Records that the upload was begun, and answers how it stands. An upload this member already began under the id is
   * left as it is: `Uploading` while it is on its way, else how it ended. Each call is a command of its own, because a
   * command sent again under its id is answered with the first receipt, which says nothing of what happened since.
   */
  readonly begun: (beginning: {
    readonly uploadId: ImportId
    readonly rows: number
    readonly pieces: number
    readonly actor: Member
  }) => Effect.Effect<UploadStanding, Forbidden | StorageUnavailable>
  /**
   * Records that the person cancelled the upload, under the command id `discard:<id>`. An upload the model holds as
   * not on its way for this member (never begun there, ended already) records nothing, and that is no failure: the
   * endpoint goes on to delete whatever pieces the person still has.
   */
  readonly discarded: (cancelling: {
    readonly uploadId: ImportId
    readonly actor: Member
  }) => Effect.Effect<void, Forbidden | StorageUnavailable>
}

/**
 * The site's client of the catalog's two upload commands a person sends.
 *
 * @category services
 */
export class UploadCommands extends Context.Service<UploadCommands, UploadCommandsShape>()($I.id("UploadCommands")) {}
