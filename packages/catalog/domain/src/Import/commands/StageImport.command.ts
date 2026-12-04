/**
 * One command of the import: the rejections only it returns, and what the import decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { commandText } from "../../CommandText.rules.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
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
  { description: "An import with this id was staged already" }
) {}

/**
 * Stage a file for review: its rows and the column each field reads by its heading
 *
 * **Details**
 *
 * The command names no organization: the import takes the one the person staging it acts in.
 *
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
    events: [ImportStaged.Event],
    rejects: [NotPermitted, ImportNotFound, AlreadyStaged]
  },
  { description: "Stage a file for review: its rows and the column each field reads by its heading" }
) {}

/**
 * Stages a file on an import that was never staged, recording one `ImportStaged` in the actor's organization.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `ImportNotFound` for an id another organization has staged; `AlreadyStaged` for any state but `Unstaged`.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(cmd)(self)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    cmd: Command
  ): (
    self: ImportState.State
  ) => Effect.Effect<ReadonlyArray<ImportStaged.Event>, AlreadyStaged | ImportNotFound | NotPermitted, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   *
   * const apply = (self: Parameters<typeof decide>[0], cmd: Parameters<typeof decide>[1]) => decide(self, cmd)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    self: ImportState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<ImportStaged.Event>, AlreadyStaged | ImportNotFound | NotPermitted, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.StageImport")(function* (
    s: ImportState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<ImportStaged.Event>, AlreadyStaged | ImportNotFound | NotPermitted, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    // Another organization's id is answered as one this organization has none of, not as taken.
    if (!ImportState.guards.Unstaged(s) && actor.organizationId !== s.organizationId) {
      return yield* ImportNotFound.make({ reason: NoImportThere })
    }
    if (!ImportState.guards.Unstaged(s)) return yield* AlreadyStaged.make({})
    return [
      ImportStaged.Event.make({
        organizationId: actor.organizationId,
        fileName: cmd.fileName,
        rows: cmd.rows,
        columns: cmd.columns,
        by: actor.memberId
      })
    ]
  })
)
