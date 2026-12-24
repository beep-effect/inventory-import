/**
 * The command that makes an upload an import: the rejection only it returns, and what the staging decision decides of
 * it across the upload and the import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { Upload } from "../../Upload/Upload.aggregate.ts"
import { NotUploading } from "../../Upload/Upload.rejection.ts"
import * as UploadState from "../../Upload/Upload.state.ts"
import * as UploadFinished from "../../Upload/events/UploadFinished.event.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Import } from "../Import.aggregate.ts"
import { ImportNotFound, NoImportThere, NotPermitted } from "../Import.rejection.ts"
import * as ImportState from "../Import.state.ts"
import * as ImportStaged from "../events/ImportStaged.event.ts"
import { Columns } from "../values/Columns.value.ts"
import { ColumnsText } from "../values/FieldColumns.value.ts"
import { StagedFileName } from "../values/StagedFileName.value.ts"

/**
 * An import with this id was staged already
 *
 * **Details**
 *
 * Every state but `Unstaged` gets it, a removed import included: an id is staged once.
 *
 * @category errors
 */
export class AlreadyStaged extends Domain.Rejection(
  "AlreadyStaged",
  {},
  $I.named("AlreadyStaged", { description: "An import with this id was staged already" })
) {}

/**
 * Stage a file for review: its rows and the column each field reads by its heading
 *
 * **Details**
 *
 * The command names no organization: the import takes the one the person staging it acts in. `importId` names the
 * upload too: an upload's id is the id its import has, and the staging finishes the one as it stages the other.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `importId`
 * @category models
 */
export class Command extends Domain.Command(
  "StageImport",
  {
    middleware: [Session],
    input: {
      importId: ImportKey,
      fileName: StagedFileName.annotateKey({ description: "The name of the file being staged" }),
      rows: S.Natural,
      columns: Columns.pipe(commandText(ColumnsText))
    },
    events: [UploadFinished.Event, ImportStaged.Event],
    rejects: [NotPermitted, ImportNotFound, AlreadyStaged, NotUploading]
  },
  $I.named("StageImport", {
    description: "Stage a file for review: its rows and the column each field reads by its heading"
  })
) {
  static readonly is = S.is(this)
}
export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StageImport"
    readonly importId: ImportKey.Encoded
    readonly fileName: string
    readonly rows: number
    readonly columns: Columns.Encoded
  }
}

/** What the decision reads for `StageImport`: the upload, and the import it becomes. Both have the command's id. */
type Reads = {
  readonly upload: Domain.Decision.Read<typeof Upload>
  readonly life: Domain.Decision.Read<typeof Import>
}

/**
 * Decisions recorded by `StageImport`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<UploadFinished.Event> | Domain.Decision.Recorded<ImportStaged.Event>
>

/**
 * Refusals returned by `StageImport`.
 *
 * @category errors
 */
export type Refusal = AlreadyStaged | ImportNotFound | NotPermitted | NotUploading

/**
 * Whether an upload is still being sent and was begun by this member in this organization, the one upload the member
 * may stage.
 *
 * @category predicates
 */
const beganHere = ({ upload, actor }: { readonly upload: UploadState.State; readonly actor: Actor }): boolean => {
  if (!UploadState.guards.Uploading(upload)) return false
  if (upload.organizationId !== actor.organizationId) return false
  if (upload.by !== actor.memberId) return false
  return true
}

/**
 * Makes an upload an import: one `UploadFinished` on the upload and one `ImportStaged` on the import, in the actor's
 * organization, or nothing on either.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ImportNotFound` for an id another organization has staged; `AlreadyStaged` for any import but an unstaged one;
 * `NotUploading` for an upload that is not on its way, or is another member's or another organization's.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Refuse a staging with no upload on its way)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const uploadStream = `Upload/${importId}`
   * const upload = { id: importId, stream: uploadStream, state: UploadState.Unbegun.make({}), version: 0,
   *   record: <E>(event: E) => Decision.recorded(uploadStream, event)
   * }
   * const lifeStream = `Import/${importId}`
   * const life = { id: importId, stream: lifeStream, state: ImportState.Unstaged.make({}), version: 0,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const command = Command.make({ importId, fileName: "bolts.csv", rows: 2, columns: "{}" })
   * const after = decide(command)({ upload, life }).pipe(Effect.flip, Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after._tag // => "NotUploading"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Finish an upload and stage its import together)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const uploadStream = `Upload/${importId}`
   * const uploading = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 2, pieces: 1 })
   * const upload = { id: importId, stream: uploadStream, state: uploading, version: 1,
   *   record: <E>(event: E) => Decision.recorded(uploadStream, event)
   * }
   * const lifeStream = `Import/${importId}`
   * const life = { id: importId, stream: lifeStream, state: ImportState.Unstaged.make({}), version: 0,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const command = Command.make({ importId, fileName: "bolts.csv", rows: 2, columns: "{}" })
   * const after = decide({ upload, life }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after.length // => 2
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.StageImport")(function* (
    { upload, life }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const actor = yield* CurrentActor
    const s = life.state
    const u = upload.state
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    // Another organization's id is answered as one this organization has none of, not as taken.
    if (!ImportState.guards.Unstaged(s) && actor.organizationId !== s.organizationId) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (!ImportState.guards.Unstaged(s)) return yield* AlreadyStaged.make({})
    // Another member's upload, or another organization's, is answered as one this member has none of.
    if (!beganHere({ upload: u, actor })) return yield* NotUploading.make({})
    return [
      upload.record(UploadFinished.Event.make({ by: actor.memberId })),
      life.record(
        ImportStaged.Event.make({
          organizationId: actor.organizationId,
          fileName: cmd.fileName,
          rows: cmd.rows,
          columns: cmd.columns,
          by: actor.memberId,
          operator: actor.operator
        })
      )
    ]
  })
)
