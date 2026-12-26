/**
 * A run over made-up sessions, planned as `agents capture` plans it: each a day after the one before, so that none waits
 * to be quiet.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { MineOwner, OwnerList } from "@beep/agent-record-model/Owner"
import type {
  CaptureStopped,
  LedgerUnreadable,
  OutboxUnwritable,
  ViewStopped
} from "@beep/agent-record/AgentRecordTool"
import type { LocalEnrollment } from "@beep/agent-record/LocalEnrollment"

import { agentsCaptureCommand } from "../../src/Agents.command.ts"
import type { OwnCapture } from "../../src/OwnCapture.task.ts"
import { ownCapture } from "../../src/OwnCapture.task.ts"
import type { RefusedSessions } from "../../src/RefusedSessions.schema.ts"
import { privateModels } from "./ModelLines.fixture.ts"

/** The name Claude Code gives the folder of a working directory: a hyphen for all but a letter or a digit. */
export const projectFolder = (directory: string): string => Str.replace(/[^A-Za-z0-9]/g, "-")(directory)

const ownedBy = (mine: ReadonlyArray<string>): OwnerList =>
  OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: mine }] })

/** What planning a run may fail with. */
export type RunFails =
  | Config.ConfigError
  | CaptureStopped
  | LedgerUnreadable
  | OutboxUnwritable
  | SourceUnreadable
  | ViewStopped

/** The next day's run over one folder of projects, whose threads in the given folders are the person's own. */
export const nextRun = Effect.fnUntraced(function* (input: {
  readonly projects: string
  readonly data: string
  readonly enrollment: LocalEnrollment
  readonly mine: ReadonlyArray<string>
  readonly refused?: Pick<RefusedSessions, "entries">
}): Effect.fn.Return<
  OwnCapture,
  RunFails,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  yield* TestClock.adjust("1 day")
  return yield* ownCapture({
    home: "/work",
    data: input.data,
    enrollment: input.enrollment,
    list: ownedBy(input.mine),
    models: privateModels,
    refused: O.getOrElse(O.fromUndefinedOr(input.refused), () => ({ entries: [] })),
    chosen: [input.projects]
  })
})

/** Write a list that gives the person the threads of the given folders into a folder of invented settings. Gives the file. */
export const listOwners = Effect.fnUntraced(function* (at: {
  readonly folder: string
  readonly mine: ReadonlyArray<string>
}): Effect.fn.Return<string, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const file = `${at.folder}/owners.json`
  const text = yield* OwnerList.FromJson.encodeEffect(ownedBy(at.mine))
  yield* fs.writeFileString(file, text)
  return file
})

const captureCommand = Command.runWith(agentsCaptureCommand, { version: "0.0.0" })

/** The next day's `agents capture` in an invented home folder, whose threads in the given folders are the person's own. */
export const captureAt = Effect.fnUntraced(function* (at: {
  readonly home: string
  readonly mine: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  Effect.Error<ReturnType<typeof captureCommand>> | S.SchemaError,
  Effect.Services<ReturnType<typeof captureCommand>>
> {
  const owners = yield* listOwners({ folder: at.home, mine: at.mine })
  yield* TestClock.adjust("1 day")
  yield* captureCommand(["--owners", owners, "--projects", `${at.home}/.claude/projects`])
})
