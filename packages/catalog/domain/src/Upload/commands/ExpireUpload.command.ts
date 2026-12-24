/**
 * One command of an upload, and what the upload decides of it. Nobody presses it: the deadline sends it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import * as UploadState from "../Upload.state.ts"
import * as UploadExpired from "../events/UploadExpired.event.ts"

/**
 * End an upload that was never finished, at its deadline
 *
 * **Details**
 *
 * It is scheduled when the upload begins and sent when its deadline comes. It acts as no one: it runs no session
 * middleware, checks no permission and names no member. It never rejects, as a scheduled command must not: on an
 * upload that is no longer on its way it records nothing.
 *
 * @see {@link Command.Encoded} for the `_tag` and `uploadId` fields
 * @category models
 */
export class Command extends Domain.Command(
  "ExpireUpload",
  {
    input: { uploadId: ImportKey },
    events: [UploadExpired.Event],
    rejects: []
  },
  $I.named("ExpireUpload", { description: "End an upload that was never finished, at its deadline" })
) {
  static readonly is = S.is(this)
}
export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks the `_tag` and `uploadId` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExpireUpload"
    readonly uploadId: ImportKey.Encoded
  }
}

/**
 * Ends an upload in flight with one `UploadExpired`; an upload that is not on its way records nothing.
 *
 * **Details**
 *
 * An upload that was finished or cancelled before its deadline stays as it ended: the deadline finds nothing to do.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Expire an upload in flight)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/ExpireUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const before = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 2, pieces: 1 })
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = decide(command)(before)
   *
   * after.length // => 1
   * ```
   */
  (cmd: Command): (self: UploadState.State) => ReadonlyArray<UploadExpired.Event>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Leave a finished upload as it ended)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/ExpireUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const before = UploadState.Finished.make({ organizationId: "org-1", by: "ana" })
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = decide(before, command)
   *
   * after.length // => 0
   * ```
   */
  (self: UploadState.State, cmd: Command): ReadonlyArray<UploadExpired.Event>
} = dual(2, (s: UploadState.State, _cmd: Command): ReadonlyArray<UploadExpired.Event> =>
  UploadState.guards.Uploading(s) ? [UploadExpired.Event.make({ organizationId: s.organizationId })] : []
)
