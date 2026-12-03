/**
 * How the upload endpoint sends a complete file to the hosted catalog and waits for its draft.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Upload } from "./values/Upload.value.ts"

/**
 * The hosted staging operation for a validated upload.
 *
 * @category services
 */
export interface StageUploadShape {
  /** Records staging under the upload id, then waits for the draft and its rows. */
  readonly stage: (input: {
    readonly upload: Upload
    readonly table: StagedTable
    readonly actor: Member
  }) => Effect.Effect<void, Forbidden | UploadNotFound | StorageUnavailable>
}

/**
 * The site's client of the catalog staging command.
 *
 * @category services
 */
export class StageUpload extends Context.Service<StageUpload, StageUploadShape>()(
  "@inventory/catalog-domain/Import/StageUpload.port/StageUpload"
) {}
