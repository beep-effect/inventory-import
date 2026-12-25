/**
 * Every Claude Code session under the folders it is given, read whole and from the first byte, as parts of threads.
 *
 * **Details**
 *
 * Nothing is written and nothing leaves the machine. The one thing not to break: a file that cannot be read makes its
 * thread's owner uncertain, and the others are still read.
 *
 * @see {@link makeShownIn} for what its lines show
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"

import { bytesCaptured, readLines } from "./CaptureFile.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import { Shown, makeShownIn, remoteName, signsOf } from "./ThreadSigns.rules.ts"
import { ThreadPart } from "./Threads.rules.ts"

/** A session's own transcript, or one of its children's, which stand in a folder with its name. */
interface SessionFile {
  readonly file: string
  readonly session: string
  readonly isMain: boolean
}

/** The transcripts under a folder of projects: `<project>/<session>.jsonl` and all under `<project>/<session>/`. */
const transcriptsIn = Effect.fn("ClaudeThreads.transcriptsIn")(function* (
  projects: string
): Effect.fn.Return<ReadonlyArray<SessionFile>, SourceUnreadable, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const entries = yield* fs
    .readDirectory(projects, { recursive: true })
    .pipe(Effect.mapError(SourceUnreadable.fromError(projects)))
  return pipe(
    A.filter(entries, Str.endsWith(".jsonl")),
    A.filterMap(
      Filter.fromPredicateOption((entry) => {
        const [, name, ...inner] = Str.split(entry, path.sep)
        return O.map(O.fromUndefinedOr(name), (first): SessionFile => ({
          file: path.join(projects, entry),
          session: Str.replace(/\.jsonl$/, "")(first),
          isMain: A.isReadonlyArrayEmpty(inner)
        }))
      })
    )
  )
})

/** The remotes of the repository a folder is in, or none for a folder that is gone or in no repository. */
const remotesAt = (folder: string) =>
  runOutcomeReader({
    program: "git",
    cwd: folder,
    args: ["config", "--get-regexp", String.raw`^remote\..*\.url$`]
  }).pipe(
    Effect.map((lines) =>
      A.filterMap(
        Str.split(lines, "\n"),
        Filter.fromPredicateOption((line) => remoteName(Str.replace(/^\S+\s+/, "")(line)))
      )
    ),
    Effect.orElseSucceed(() => A.empty<string>())
  )

/**
 * The sessions of Claude Code as parts of threads, and how much of them could not be read
 *
 * @category models
 */
export interface ReadParts {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly unreadFiles: number
  readonly unreadLines: number
}

/**
 * Read every session under the folders of projects.
 *
 * **Details**
 *
 * A session that went on in another folder, or under another account, has files in both, and they are one part. Git is
 * asked once for each folder that a line ran in.
 *
 * @see {@link ThreadPart} for what is made of each session
 * @category programs
 */
export const readClaudeParts = Effect.fn("ClaudeThreads.readClaudeParts")(function* (input: {
  readonly projects: ReadonlyArray<string>
  readonly list: OwnerList
  readonly home: string
}): Effect.fn.Return<
  ReadParts,
  SourceUnreadable,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const shownIn = yield* makeShownIn(input)
  const files = yield* Effect.forEach(input.projects, transcriptsIn, { concurrency: 1 }).pipe(Effect.map(A.flatten))

  const showFile = Effect.fn("ClaudeThreads.showFile")(function* ({
    file,
    isMain
  }: SessionFile): Effect.fn.Return<Shown, SourceUnreadable, FileSystem.FileSystem> {
    const pieces = Stream.paginate(0, (from: number) =>
      Effect.map(
        readLines({ file, from }),
        O.match({
          onNone: () => [A.empty<Shown>(), O.none<number>()] as const,
          onSome: ({ bytes, cursor }) =>
            [
              [shownIn({ lines: new TextDecoder().decode(bytes), isMain })],
              O.some(cursor).pipe(bytesCaptured, O.some)
            ] as const
        })
      )
    )
    const shown = yield* Stream.runCollect(pieces)
    return Shown.sum(shown)
  })

  const read = yield* Effect.forEach(
    files,
    (one) =>
      Effect.all(
        { info: fs.stat(one.file).pipe(Effect.option), shown: showFile(one).pipe(Effect.option) },
        { concurrency: 1 }
      ).pipe(Effect.map(({ info, shown }) => ({ ...one, info, shown }))),
    { concurrency: 1 }
  )
  const sessions = A.map(R.toEntries(A.groupBy(read, ({ session }) => session)), ([session, own]) => ({
    session,
    own,
    shown: Shown.sum(A.map(own, ({ shown }) => O.getOrElse(shown, () => Shown.unread)))
  }))

  const folders = A.dedupe(A.flatMap(sessions, ({ shown }) => A.map(shown.ran, ({ folder }) => folder)))
  const looked = yield* Effect.forEach(
    folders,
    (folder) => Effect.map(remotesAt(folder), (remotes) => [folder, remotes] as const),
    { concurrency: 8 }
  )
  const remotes = HashMap.fromIterable(looked)
  const ofPath = OwnerList.ofPath(input.list)
  const ofRemote = OwnerList.ofRemote(input.list)
  const signs = signsOf((folder) =>
    A.getSomes([
      ofPath(folder),
      ...A.map(
        remotes.pipe(
          HashMap.get(folder),
          O.getOrElse(() => A.empty<string>())
        ),
        ofRemote
      )
    ])
  )

  return {
    parts: A.map(sessions, ({ session, own, shown }) => {
      const infos = A.filterMap(
        own,
        Filter.fromPredicateOption(({ info }) => info)
      )
      const changes = A.filterMap(
        infos,
        Filter.fromPredicateOption(({ mtime }) => O.flatMap(mtime, DateTime.make))
      )
      return ThreadPart.make({
        session,
        sameThreadAs: A.filter(shown.sameThreadAs, (source) => source !== session),
        startedBy: A.filter(shown.startedBy, (starter) => starter !== session),
        signs: signs(shown),
        size: A.reduce(
          A.map(infos, ({ size }) => size),
          ByteSize.zero,
          ByteSize.sum
        ),
        changedAt: A.match(changes, {
          onEmpty: () => DateTime.makeUnsafe(0),
          onNonEmpty: A.max(DateTime.Order)
        }).pipe(DateTime.toUtc)
      })
    }),
    unreadFiles: A.countBy(read, ({ shown }) => O.isNone(shown)),
    unreadLines: Num.sumAll(A.map(sessions, ({ shown }) => shown.unread))
  }
})
