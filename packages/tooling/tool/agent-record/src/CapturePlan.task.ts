/**
 * What one run captures of Claude Code: the threads of the person's own store that changed.
 *
 * **Details**
 *
 * A thread of a client, a private one and one to sort stay out, and so does a session whose repository has no name. The
 * one thing not to break: a file is planned with the size and time it had when its session was judged, so the reader can
 * tell what was added since, which nobody judged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { OwnerList } from "@beep/agent-record-model/Owner"
import { Owner } from "@beep/agent-record-model/Owner"
import { FileType } from "@beep/schema/FileType"

import { CaptureLedger, lastCapture } from "./CaptureLedger.schema.ts"
import type { StandingFile } from "./CapturePlan.rules.ts"
import { isTranscript, oneCopyOfEach, repositoryAmong, stampOf } from "./CapturePlan.rules.ts"
import type { CapturedSessions } from "./CapturedSessions.schema.ts"
import { CapturedSession, SessionStamp } from "./CapturedSessions.schema.ts"
import type { Due } from "./Due.rules.ts"
import { dueAmong } from "./Due.rules.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import type { MachineThreads } from "./OwnThreads.task.ts"
import { refusesFile } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import type { PlacedThread } from "./Threads.rules.ts"

/**
 * One project folder and the files that a run reads in it
 *
 * @category models
 */
export interface PlannedSource {
  readonly root: string
  readonly repository: RepositoryName
  readonly files: ReadonlyArray<StandingFile & { readonly session: string }>
}

/**
 * What one run captures of Claude Code, and what it leaves with the reason
 *
 * @category models
 */
export interface CapturePlan extends Omit<Due, "sessions"> {
  /** Every folder of projects that was read. */
  readonly places: ReadonlyArray<string>
  readonly sources: ReadonlyArray<PlannedSource>
  /** The sessions taken, each with its files as they were when it was judged. */
  readonly sessions: ReadonlyArray<CapturedSession>
  /** The first folder of each session of the person's own whose repository has no name. */
  readonly unnamed: ReadonlyArray<string>
  /** How many sessions of the person's own were erased from the store. */
  readonly refused: number
  /** How many sessions of the person's own wait because their files could not be listed. */
  readonly unlisted: number
  /** How many sessions were captured before and belong to another store now. */
  readonly elsewhere: number
}

/** The files under the session's folder of a project folder, all but those a transcript was already read as. */
const filesUnder = Effect.fn("CapturePlan.filesUnder")(function* (at: {
  readonly root: string
  readonly session: string
}): Effect.fn.Return<ReadonlyArray<StandingFile>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const entries = yield* fs.readDirectory(path.join(at.root, at.session), { recursive: true })
  const found = yield* Effect.forEach(
    entries,
    (entry) => {
      const file = path.join(at.session, entry)
      return Effect.map(fs.stat(path.join(at.root, file)), ({ type, size, mtime }) => ({
        isFile: FileType.is.File(type),
        root: at.root,
        file,
        size: Number(ByteSize.toBigInt(size)),
        changedAt: O.match(mtime, { onNone: () => 0, onSome: (time) => time.getTime() })
      }))
    },
    { concurrency: 8 }
  )
  return A.map(
    A.filter(found, ({ isFile }) => isFile),
    Struct.omit(["isFile"])
  )
})

/** The project folders that have a folder of a session's other files, by session. */
const sessionFolders = Effect.fn("CapturePlan.sessionFolders")(function* (
  places: ReadonlyArray<string>
): Effect.fn.Return<
  Readonly<Record<string, A.NonEmptyReadonlyArray<{ readonly root: string; readonly session: string }>>>,
  SourceUnreadable,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const listed = yield* Effect.forEach(
    places,
    (place) =>
      fs.readDirectory(place).pipe(
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())),
        Effect.mapBoth({
          onFailure: SourceUnreadable.fromError(place),
          onSuccess: A.map((folder) => path.join(place, folder))
        })
      ),
    { concurrency: 1 }
  )
  const held = yield* Effect.forEach(
    A.flatten(listed),
    (root) =>
      fs.readDirectory(root).pipe(
        // What is no folder of transcripts holds none, and one that cannot be read stopped its sessions already.
        Effect.orElseSucceed(() => A.empty<string>()),
        Effect.map((entries) =>
          A.map(
            A.filter(entries, (entry) => !isTranscript(entry)),
            (session) => ({ root, session })
          )
        )
      ),
    { concurrency: 16 }
  )
  return A.groupBy(A.flatten(held), ({ session }) => session)
})

/**
 * Plan what one run captures: the threads that go to his own store, that changed since they were captured and that are
 * due.
 *
 * @see {@link dueAmong} for which are due
 * @category programs
 */
export const planCapture = Effect.fn("agents.planCapture")(function* (input: {
  readonly read: Pick<MachineThreads, "threads" | "sessions" | "projects" | "places">
  readonly enrollment: LocalEnrollment
  readonly list: OwnerList
  readonly captured: CapturedSessions
  readonly ledger: CaptureLedger
  readonly refused: Pick<RefusedSessions, "entries">
  /** How much one run takes, two GiB where none is given. */
  readonly atMost?: number
}): Effect.fn.Return<CapturePlan, SourceUnreadable, FileSystem.FileSystem | Path.Path> {
  const { read, enrollment, list, captured, ledger, refused, ...room } = input
  const path = yield* Path.Path
  const places = read.projects
  const seen = HashMap.fromIterable(A.map(read.sessions, (one) => [one.session, one] as const))
  const nameAmong = repositoryAmong({ enrolled: enrollment.repositories, listed: list.repositories })
  const refuses = refusesFile(refused)
  const isRefused = (session: string) => refuses({ harness: "ClaudeCode", file: `${session}.jsonl` })
  const [mine, others] = A.partition(read.threads, (thread) =>
    Owner.guards.Mine(thread.placement.owner) ? Result.succeed(thread) : Result.fail(thread)
  )
  const sessionsIn = A.flatMap(({ parts }: PlacedThread) => A.map(parts, ({ session }) => session))

  const own = A.flatMap(sessionsIn(mine), (session) =>
    seen.pipe(
      HashMap.get(session),
      O.map((one) => ({ ...one, repository: nameAmong(one.ran), isRefused: isRefused(session) })),
      O.toArray
    )
  )
  const allowed = A.filter(own, (one) => !one.isRefused)
  const named = A.flatMap(allowed, ({ repository, ...one }) =>
    repository.pipe(
      O.map((name) => ({ ...one, repository: name })),
      O.toArray
    )
  )

  const folders = yield* sessionFolders(places)
  /** Every file of a session, a transcript as it was before it was read. */
  const standing = Effect.fnUntraced(function* (
    one: (typeof named)[number]
  ): Effect.fn.Return<ReadonlyArray<StandingFile>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
    const transcripts = A.map(one.transcripts, ({ projects, file, size, changedAt }): StandingFile => {
      const root = path.join(projects, A.headNonEmpty(Str.split(path.relative(projects, file), path.sep)))
      return { root, file: path.relative(root, file), size, changedAt }
    })
    const around = yield* Effect.forEach(
      R.get(folders, one.session).pipe(
        O.getOrElse(() => A.empty<{ readonly root: string; readonly session: string }>())
      ),
      filesUnder,
      { concurrency: 1 }
    )
    const isKnown = HashSet.fromIterable(A.map(transcripts, ({ root, file }) => path.join(root, file)))
    return [
      ...transcripts,
      ...A.filter(A.flatten(around), ({ root, file }) => !HashSet.has(isKnown, path.join(root, file)))
    ]
  })
  const listed = yield* Effect.forEach(
    named,
    (one) =>
      standing(one).pipe(
        Effect.map((files) => ({ ...one, files })),
        Effect.option
      ),
    { concurrency: 8 }
  )
  const ready = HashMap.fromIterable(A.map(A.getSomes(listed), (one) => [one.session, one] as const))
  const stamps = HashMap.map(ready, ({ files }) => SessionStamp.make(stampOf(files)))

  const now = yield* DateTime.now
  const threads = A.flatMap(mine, (thread) =>
    A.match(
      A.filter(thread.parts, ({ session }) => HashMap.has(ready, session)),
      { onEmpty: () => [], onNonEmpty: (parts) => [Struct.assign(thread, { parts })] }
    )
  )
  const { sessions, ...due } = dueAmong({ threads, stamps, captured, now, ...room })
  const taken = A.flatMap(sessions, (session) => ready.pipe(HashMap.get(session), O.toArray))

  const lastOf = lastCapture(CaptureLedger.byFile(ledger))
  const planned = A.flatMap(taken, ({ session, repository, files }) =>
    A.map(oneCopyOfEach({ files, places, captured: lastOf }), (file) => ({ ...file, session, repository }))
  )
  const sources = pipe(
    A.groupBy(planned, ({ root, repository }) => `${repository}\n${root}`),
    R.values,
    A.map((files): PlannedSource => ({ root: files[0].root, repository: files[0].repository, files }))
  )
  // A receipt once a day says that this harness was looked at, also when nothing of it had changed. Where a folder could
  // not be listed it was not, and the store's check for quiet days is to find that out.
  const idle = pipe(
    O.all({ root: A.head(places), first: A.head(enrollment.repositories) }),
    O.filter(() => due.isDaily && A.every(read.places, ({ sessions: listing }) => Result.isSuccess(listing))),
    O.map(({ root, first }): PlannedSource => ({ root, repository: first.repository, files: [] })),
    O.toArray
  )
  const kept = HashSet.fromIterable(sessionsIn(others))
  const before = A.dedupe(A.map(ledger.entries, ({ file }) => Str.replace(/(?:\.jsonl)?(?:\/.*)?$/, "")(file)))
  return {
    ...due,
    places,
    sources: A.isReadonlyArrayNonEmpty(sources) ? sources : idle,
    sessions: A.flatMap(taken, ({ session }) =>
      stamps.pipe(
        HashMap.get(session),
        O.map((stamp) => CapturedSession.make({ session, stamp })),
        O.toArray
      )
    ),
    unnamed: A.map(
      A.filter(allowed, ({ repository }) => O.isNone(repository)),
      ({ ran }) => O.match(A.head(ran), { onNone: () => "no folder", onSome: ({ folder }) => folder })
    ),
    refused: own.length - allowed.length,
    unlisted: listed.length - HashMap.size(ready),
    elsewhere: A.countBy(before, (session) => HashSet.has(kept, session))
  }
})
