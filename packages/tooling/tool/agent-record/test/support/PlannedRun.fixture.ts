/**
 * Runs of the capture over invented sessions, from what is planned to what is kept and noted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { GitHubLogin, MachineName, RepositoryName } from "@beep/agent-record-model/Common"
import { Cursor, Manifest } from "@beep/agent-record-model/Evidence"
import { Redactor } from "@beep/agent-record-model/Redactor"
import { SourceReader } from "@beep/agent-record-model/SourceReader"
import { capture } from "@beep/agent-record/Capture"
import { EnrolledRepository, LocalEnrollment } from "@beep/agent-record/LocalEnrollment"
import { makeRedactor } from "@beep/agent-record/Redaction"

import type { OwnCapture } from "../../src/OwnCapture.task.ts"
import { modelLine } from "./ModelLines.fixture.ts"
import type { RunFails } from "./OwnRun.fixture.ts"
import { nextRun, projectFolder } from "./OwnRun.fixture.ts"

/** What a run in a test may fail with. */
export type PlannedFails = PlatformError.PlatformError | S.SchemaError | RunFails
/** What a run in a test needs. */
export type PlannedNeeds =
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | Digest.Digest
  | ChildProcessSpawner.ChildProcessSpawner

/** A repository with the one folder it is cloned in. */
export const named = ({ repository, folder }: { readonly repository: string; readonly folder: string }) =>
  EnrolledRepository.make({ repository: RepositoryName.make(repository), clones: [folder] })

/** One session of a day in 1970, since the clock of a test begins there. */
export interface Planted {
  readonly session: string
  /** The folder it ran in. */
  readonly folder?: string
  /** How many times it was asked to go on. */
  readonly turns?: number
  /** The hour it last changed at, from the clock's beginning. */
  readonly hour?: number
  /** Lines at its end that name no model. */
  readonly ends?: string
}

export const transcriptOf = ({ session, folder = "/work/widgets", turns = 1, ends = "" }: Planted): string =>
  pipe(
    A.makeBy(turns, (turn) => {
      const user = `{"type":"user","uuid":"${session}-${turn}","cwd":"${folder}","message":{"content":"Go on ${turn}."}}\n`
      return user + modelLine()
    }),
    A.append(ends),
    A.join("")
  )

/** Write a file into the folder with a session's name beside its transcript. Gives the file. */
export const plantBeside = Effect.fnUntraced(function* (at: {
  /** The session's transcript. */
  readonly transcript: string
  readonly name: string
  readonly text: string
  readonly hour?: number
}): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const { transcript, name, text, hour = 0 } = at
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(Str.replace(/\.jsonl$/, "")(transcript), name)
  yield* fs.makeDirectory(path.dirname(file), { recursive: true })
  yield* fs.writeFileString(file, text)
  yield* fs.utimes(file, hour * 3600, hour * 3600)
  return file
})

/** Write a session into a folder of projects. Gives its transcript. */
export const plant = Effect.fnUntraced(function* (
  at: Planted & { readonly projects: string }
): Effect.fn.Return<string, PlannedFails, PlannedNeeds> {
  const { projects, session, folder = "/work/widgets", hour = 0 } = at
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.join(projects, projectFolder(folder))
  const file = path.join(root, `${session}.jsonl`)
  yield* fs.makeDirectory(root, { recursive: true })
  yield* fs.writeFileString(file, transcriptOf(at))
  yield* fs.utimes(file, hour * 3600, hour * 3600)
  return file
})

export const enrollment = LocalEnrollment.make({
  person: GitHubLogin.make("octocat"),
  machine: MachineName.make("test-machine"),
  repositories: [named({ repository: "example/widgets", folder: "/work/widgets" })]
})

/** A machine with one folder of projects, an older copy of it and a folder for what is captured. */
export const machine = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly projects: string; readonly copies: readonly [string]; readonly data: string },
  PlannedFails,
  PlannedNeeds
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const projects = path.join(root, "now")
  const older = path.join(root, "older")
  yield* fs.makeDirectory(projects)
  yield* fs.makeDirectory(older)
  return { projects, copies: [older], data: path.join(root, "data") }
})

export type Where = Omit<Parameters<typeof nextRun>[0], "enrollment" | "mine"> & {
  readonly mine?: ReadonlyArray<string>
}

export const plannedAt = ({ mine = ["/work"], ...where }: Where) => nextRun({ ...where, enrollment, mine })

/** What a capture kept something of, each file with how far it was read, and what it could not read. */
interface Taken {
  readonly files: ReadonlyArray<readonly [file: string, to: number]>
  readonly unread: ReadonlyArray<string>
}

/** Capture what a run planned and note it. */
const takingAll = Effect.fnUntraced(function* (at: {
  readonly own: OwnCapture
  readonly data: string
}): Effect.fn.Return<Taken, PlannedFails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { run, unread } = yield* capture({ enrollment, data: at.data }).pipe(
    Effect.provideService(SourceReader, at.own.reader),
    Effect.provideService(Redactor, makeRedactor({ machineSecrets: [] }))
  )
  yield* at.own.note
  const file = path.join(run, "manifest.json")
  const isThere = yield* fs.exists(file)
  if (!isThere) return { files: [], unread }
  const manifest = yield* Effect.flatMap(fs.readFileString(file), Manifest.FromJson.decodeEffect)
  const files = A.map(
    manifest.segments,
    ({ file: from, cursor }) => [from, Cursor.guards.Bytes(cursor) ? cursor.to : 0] as const
  )
  return { files, unread }
})

/** Capture what a run planned and note it. Gives each file kept something of, with how far it was read. */
export const taking = (at: { readonly own: OwnCapture; readonly data: string }) =>
  Effect.map(takingAll(at), ({ files }) => files)

export const runAt = (where: Where) =>
  Effect.flatMap(plannedAt(where), (own) =>
    Effect.map(takingAll({ own, data: where.data }), (all) => Struct.assign(all, { own }))
  )

export const taken = ({ plan }: OwnCapture): ReadonlyArray<string> => A.map(plan.sessions, ({ session }) => session)
