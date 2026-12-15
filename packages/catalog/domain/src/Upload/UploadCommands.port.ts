/**
 * How the upload endpoints record an upload's beginning and its cancelling in the catalog's model, as the signed-in
 * person, before they write or delete its pieces. The site's Worker gives it; a server run without a model gives none,
 * and the endpoints then write only the pieces. The one thing not to break: the fact is recorded first and the rows
 * follow, so a piece is never stored for an upload the model does not know.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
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
   * Records that the upload was begun, under the command id `upload:<key>`, so a begin sent again with its key is
   * answered as the first time. An upload already begun under this id is left as it is.
   */
  readonly begun: (beginning: {
    readonly uploadId: ImportId
    readonly key: UploadKey
    readonly rows: number
    readonly pieces: number
    readonly actor: Member
  }) => Effect.Effect<void, Forbidden | StorageUnavailable>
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
