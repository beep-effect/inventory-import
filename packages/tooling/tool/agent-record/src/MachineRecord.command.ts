/**
 * Where a command finds this machine's record: its folders, its enrollment and the Worker of its store.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Flag from "effect/cli/Flag"

import type { TransferStopped } from "./AgentRecordTool.errors.ts"
import { EnrollmentUnreadable, PrivateModelsUnreadable } from "./AgentRecordTool.errors.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { PrivateModelList } from "./PrivateModelList.schema.ts"
import { urlOf } from "./Transfer.command.ts"

/**
 * The folders the record uses on this machine, each from its flag or from the home folder.
 *
 * @category getters
 */
export const folders = Effect.fn("agents.folders")(function* (given: {
  readonly enrollment: O.Option<string>
  readonly data: O.Option<string>
  readonly projects: O.Option<string>
}): Effect.fn.Return<
  { readonly enrollment: string; readonly data: string; readonly projects: string },
  Config.ConfigError,
  Path.Path
> {
  const path = yield* Path.Path
  const home = yield* Config.String("HOME")
  return {
    enrollment: O.getOrElse(given.enrollment, () => path.join(home, ".config", "agent-record", "enrollment.json")),
    data: O.getOrElse(given.data, () => path.join(home, ".local", "share", "agent-record")),
    projects: O.getOrElse(given.projects, () => path.join(home, ".claude", "projects"))
  }
})

/**
 * The machine's enrollment, read from its file.
 *
 * @category getters
 */
export const readEnrollment = Effect.fn("agents.readEnrollment")(function* (
  file: string
): Effect.fn.Return<LocalEnrollment, EnrollmentUnreadable, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file).pipe(Effect.mapError(EnrollmentUnreadable.fromError(file)))
  return yield* LocalEnrollment.FromJson.decodeEffect(text).pipe(Effect.mapError(EnrollmentUnreadable.fromError(file)))
})

/**
 * How the names of the private models begin, read from `private-models.json` in the folder of another file of settings.
 *
 * @category getters
 */
export const readPrivateModels = Effect.fn("agents.readPrivateModels")(function* (
  settings: string
): Effect.fn.Return<PrivateModelList, PrivateModelsUnreadable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(path.dirname(settings), "private-models.json")
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(PrivateModelList.FromJson.decodeEffect),
    Effect.mapError(() => PrivateModelsUnreadable.make({ file }))
  )
})

/**
 * The flags that name a store on this machine.
 *
 * @see {@link rebuildMachine} for what they give
 * @category constants
 */
export const rebuildMachineFlags = {
  enrollment: Flag.String("enrollment").pipe(
    Flag.withDescription("The rebuild machine's enrollment file"),
    Flag.optional
  ),
  worker: Flag.String("worker").pipe(Flag.withDescription("The ingest Worker origin"), Flag.optional)
}

/**
 * The enrollment and the store of this machine, each from its flag or from its default place.
 *
 * @see {@link rebuildMachineFlags} for the flags
 * @category getters
 */
export const rebuildMachine = Effect.fn("agents.rebuildMachine")(function* (args: {
  readonly enrollment: O.Option<string>
  readonly worker: O.Option<string>
}): Effect.fn.Return<
  { readonly file: string; readonly data: string; readonly enrollment: LocalEnrollment; readonly url: string },
  Config.ConfigError | EnrollmentUnreadable | TransferStopped,
  FileSystem.FileSystem | Path.Path
> {
  const where = yield* folders({ enrollment: args.enrollment, data: O.none(), projects: O.none() })
  const enrollment = yield* readEnrollment(where.enrollment)
  const origin = O.getOrUndefined(args.worker) ?? enrollment.worker ?? (yield* Config.String("AGENT_RECORD_WORKER"))
  const url = yield* urlOf(origin)
  return { file: where.enrollment, data: where.data, enrollment, url }
})
