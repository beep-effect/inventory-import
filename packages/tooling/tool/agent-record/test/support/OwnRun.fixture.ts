/**
 * A run over made-up sessions, planned as `agents capture` plans it: each a day after the one before, so that none waits
 * to be quiet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import type * as Duration from "effect/Duration"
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
import type { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"

import { agentsCaptureCommand } from "../../src/Agents.command.ts"
import type { StillHeld } from "../../src/Learnt.task.ts"
import type { OwnCapture } from "../../src/OwnCapture.task.ts"
import { ownCapture } from "../../src/OwnCapture.task.ts"
import type { RefusedSessions } from "../../src/RefusedSessions.schema.ts"
import { privateModels } from "./ModelLines.fixture.ts"

/** The name Claude Code gives the folder of a working directory: a hyphen for all but a letter or a digit. */
export const projectFolder = (directory: string): string => Str.replace(/[^A-Za-z0-9]/g, "-")(directory)

const ownedBy = ({
  mine,
  repositories = []
}: {
  readonly mine: ReadonlyArray<string>
  readonly repositories?: ReadonlyArray<EnrolledRepository>
}): OwnerList => OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: mine }], repositories })

/** What planning a run may fail with. */
export type RunFails =
  | Config.ConfigError
  | CaptureStopped
  | LedgerUnreadable
  | OutboxUnwritable
  | SourceUnreadable
  | ViewStopped

/** The next run over some folders of projects, a day later unless said, whose threads in the given folders are the person's own. */
export const nextRun = Effect.fnUntraced(function* (input: {
  readonly projects: string
  /** Other folders of projects, read after that one. */
  readonly copies?: ReadonlyArray<string>
  readonly data: string
  readonly enrollment: LocalEnrollment
  readonly mine: ReadonlyArray<string>
  /** The names that the list of owners gives. */
  readonly repositories?: ReadonlyArray<EnrolledRepository>
  /** The whole list of owners, in the place of one that says only what is the person's own. */
  readonly list?: OwnerList
  readonly refused?: Pick<RefusedSessions, "entries">
  /** How long after the last run this one is. */
  readonly wait?: Duration.Input
  readonly mayLearnAnew?: boolean
  /** The home folder. Only below it does a folder that cannot be opened put a thread in doubt. */
  readonly home?: string
  /** The check that no other run began, where a case has another one begin. */
  readonly stillHeld?: StillHeld
}): Effect.fn.Return<
  OwnCapture,
  RunFails,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { copies = [], wait = "1 day", mayLearnAnew = false, home = "/work", stillHeld = Effect.void } = input
  yield* TestClock.adjust(wait)
  return yield* ownCapture({
    home,
    data: input.data,
    enrollment: input.enrollment,
    list: O.getOrElse(O.fromUndefinedOr(input.list), () => ownedBy(input)),
    models: privateModels,
    refused: O.getOrElse(O.fromUndefinedOr(input.refused), () => ({ entries: [] })),
    stillHeld,
    chosen: [input.projects, ...copies],
    mayLearnAnew
  })
})

/** Write a list that gives the person the threads of the given folders into a folder of invented settings. Gives the file. */
export const listOwners = Effect.fnUntraced(function* (at: {
  readonly folder: string
  readonly mine: ReadonlyArray<string>
}): Effect.fn.Return<string, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const file = `${at.folder}/owners.json`
  const text = yield* OwnerList.FromJson.encodeEffect(ownedBy({ mine: at.mine }))
  yield* fs.writeFileString(file, text)
  return file
})

/** `agents capture` as the given arguments start it. */
export const captureCommand = Command.runWith(agentsCaptureCommand, { version: "0.0.0" })

/** The next `agents capture` in an invented home folder, a day later unless said, whose threads in the given folders are the person's own. */
export const captureAt = Effect.fnUntraced(function* (at: {
  readonly home: string
  readonly mine: ReadonlyArray<string>
  /** Other folders of projects, read after the home folder's own. */
  readonly copies?: ReadonlyArray<string>
  readonly wait?: Duration.Input
  readonly flags?: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  Effect.Error<ReturnType<typeof captureCommand>> | S.SchemaError,
  Effect.Services<ReturnType<typeof captureCommand>>
> {
  const { home, mine, copies = [], wait = "1 day", flags = [] } = at
  const owners = yield* listOwners({ folder: home, mine })
  yield* TestClock.adjust(wait)
  const places = A.flatMap([`${home}/.claude/projects`, ...copies], (projects) => ["--projects", projects])
  yield* captureCommand(["--owners", owners, ...places, ...flags])
})
