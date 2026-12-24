/**
 * One command of an upload, and what the upload decides of it; it returns no rejection of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { NotPermitted } from "../../Import/Import.rejection.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { NotUploading } from "../Upload.rejection.ts"
import * as UploadState from "../Upload.state.ts"
import * as UploadDiscarded from "../events/UploadDiscarded.event.ts"

/**
 * Cancel the sender's own upload while its file is on its way
 *
 * **Details**
 *
 * The fact is recorded first; the upload's pieces are deleted after it.
 *
 * @see {@link Command.Encoded} for the `_tag` and `uploadId` fields
 * @category models
 */
export class Command extends Domain.Command(
  "DiscardUpload",
  {
    middleware: [Session],
    input: { uploadId: ImportKey },
    events: [UploadDiscarded.Event],
    rejects: [NotPermitted, NotUploading]
  },
  $I.named("DiscardUpload", { description: "Cancel the sender's own upload while its file is on its way" })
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
    readonly _tag: "DiscardUpload"
    readonly uploadId: ImportKey.Encoded
  }
}

/**
 * Cancels an upload in flight that the actor began, recording one `UploadDiscarded`.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `NotUploading` for an upload that is not on its way, or is another member's or another organization's.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Cancel the sender's own upload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/DiscardUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 2, pieces: 1 })
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.by // => "ana"
   * ```
   */
  (
    cmd: Command
  ): (
    self: UploadState.State
  ) => Effect.Effect<ReadonlyArray<UploadDiscarded.Event>, NotPermitted | NotUploading, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Cancel the sender's own upload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/DiscardUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 2, pieces: 1 })
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.by // => "ana"
   * ```
   */
  (
    self: UploadState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<UploadDiscarded.Event>, NotPermitted | NotUploading, CurrentActor>
} = dual(
  2,
  Effect.fn("Upload.DiscardUpload")(function* (
    s: UploadState.State,
    _cmd: Command
  ): Effect.fn.Return<ReadonlyArray<UploadDiscarded.Event>, NotPermitted | NotUploading, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    // Another member's upload, or another organization's, is answered as one this member has none of.
    if (!UploadState.guards.Uploading(s)) return yield* NotUploading.make({})
    if (actor.organizationId !== s.organizationId) return yield* NotUploading.make({})
    if (actor.memberId !== s.by) return yield* NotUploading.make({})
    return [UploadDiscarded.Event.make({ by: actor.memberId })]
  })
)
