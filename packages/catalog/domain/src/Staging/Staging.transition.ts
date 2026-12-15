/**
 * The rules of every step `Staging` takes: an upload becoming an import. Each is written here with its type on its
 * name: the lock keeps a rule's text, and this is that text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as ImportState from "../Import/Import.state.ts"
import type * as StageImport from "../Import/commands/StageImport.command.ts"
import type * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import * as UploadState from "../Upload/Upload.state.ts"
import type * as UploadFinished from "../Upload/events/UploadFinished.event.ts"

/** What `Staging` reads, before a step or after it: the upload, and the import it becomes. */
type States = { readonly upload: UploadState.State; readonly life: ImportState.State }
/** One step `Staging` takes: the states it read, the command, the events it recorded, and the states after. */
type Transition = {
  readonly before: States
  readonly after: States
  readonly command: StageImport.Command
  readonly events: ReadonlyArray<UploadFinished.Event | ImportStaged.Event>
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * An import is staged only from an upload that is on its way, and only once: the import was never staged.
 *
 * @category properties
 */
export const AnImportIsStagedOnlyFromAnUploadOnItsWay: Rule = ({ before }) =>
  UploadState.guards.Uploading(before.upload) && ImportState.guards.Unstaged(before.life)

/**
 * Only the member who began the upload stages it, acting in the organization it was begun in.
 *
 * @category properties
 */
export const OnlyItsStarterStagesAnUpload: Asked = Effect.fn("Staging.OnlyItsStarterStagesAnUpload")(function* ({
  before
}): Effect.fn.Return<boolean, never, CurrentActor> {
  if (!UploadState.guards.Uploading(before.upload)) return false
  const actor = yield* CurrentActor
  return actor.memberId === before.upload.by && actor.organizationId === before.upload.organizationId
})

/**
 * The upload is finished and the import staged in the same step: neither without the other.
 *
 * @category properties
 */
export const AnUploadIsFinishedAndItsImportStagedTogether: Rule = ({ after }) =>
  UploadState.guards.Finished(after.upload) && ImportState.guards.Open(after.life)

/**
 * The import is staged in the organization its upload was begun in.
 *
 * @category properties
 */
export const TheImportIsStagedInItsUploadsOrganization: Rule = ({ before, after }) =>
  !UploadState.guards.Uploading(before.upload)
  || !ImportState.guards.Open(after.life)
  || after.life.organizationId === before.upload.organizationId

/**
 * The import holds the rows and the columns its staging says.
 *
 * @category properties
 */
export const TheImportHoldsWhatItsStagingSays: Rule = ({ after, command }) =>
  !ImportState.guards.Open(after.life) || (after.life.rows === command.rows && after.life.columns === command.columns)

/**
 * Both events of a staging say who staged: the member who acts.
 *
 * @category properties
 */
export const EveryEventOfAStagingSaysWhose: Asked = Effect.fn("Staging.EveryEventOfAStagingSaysWhose")(function* ({
  events
}): Effect.fn.Return<boolean, never, CurrentActor> {
  const actor = yield* CurrentActor
  return A.every(events, (e) => e.by === actor.memberId)
})

/**
 * A viewer stages nothing: the member who acts is not a viewer.
 *
 * @category properties
 */
export const AViewerStagesNothing: Asked = Effect.fn("Staging.AViewerStagesNothing")(function* (): Effect.fn.Return<
  boolean,
  never,
  CurrentActor
> {
  const actor = yield* CurrentActor
  return actor.role !== "viewer"
})
