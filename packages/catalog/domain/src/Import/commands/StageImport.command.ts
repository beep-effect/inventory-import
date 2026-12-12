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
import { $I } from "../../internal/identity.ts"
import { operatorOf } from "../../internal/operatorOf.ts"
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
  $I.named("AlreadyStaged", { description: "An import with this id was staged already" })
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
  $I.named("StageImport", {
    description: "Stage a file for review: its rows and the column each field reads by its heading"
  })
) {
  static readonly is = S.is(this)
}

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
   * **Example** (Record the number of staged rows)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Unstaged.make({})
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), fileName: "bolts.csv", rows: 2, columns: "{}" })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.rows // => 2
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
   * **Example** (Record the number of staged rows)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Import/commands/StageImport.command"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Unstaged.make({})
   * const command = Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), fileName: "bolts.csv", rows: 2, columns: "{}" })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.rows // => 2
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
        by: actor.memberId,
        ...operatorOf(actor)
      })
    ]
  })
)
