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
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import { bytesCaptured, readLines, readRest } from "./CaptureFile.task.ts"
import { makeFolderOwners, withRealFolders } from "./FolderOwners.task.ts"
import { Shown, beginsAtCompaction, makeShownIn, signsOf } from "./ThreadSigns.rules.ts"
import { ThreadPart } from "./Threads.rules.ts"

/**
 * A session's own transcript, or one of its children's. Those stand in a folder with its name. Older versions wrote a
 * sub-agent's beside its parent's, as `agent-<id>.jsonl`, and only its lines name the parent.
 */
interface SessionFile {
  readonly file: string
  readonly session: string
  readonly isMain: boolean
  readonly isLoneChild: boolean
  /**
   * What the copies of one file of a session have in common: an older copy of a projects folder has its path under it,
   * and a child keeps its own under the session wherever that went on.
   */
  readonly copyOf: string
}

/** What a file showed, or the doubt alone where it could not be read. */
const shownOf = ({ got }: { readonly got: O.Option<{ readonly shown: Shown }> }): Shown =>
  O.match(got, { onNone: () => Shown.unread, onSome: ({ shown }) => shown })

/** How large a file is, or nothing where the machine does not say. */
const sizeOf = ({ info }: { readonly info: O.Option<FileSystem.File.Info> }): ByteSize.ByteSize =>
  O.match(info, { onNone: () => ByteSize.zero, onSome: ({ size }) => size })

/** The files of a session by what they are copies of. */
const byCopy = <File extends SessionFile>(files: ReadonlyArray<File>): ReadonlyArray<A.NonEmptyReadonlyArray<File>> =>
  R.values(A.groupBy(files, ({ copyOf }) => copyOf))

/** A session's name as Claude Code gives it. */
const sessionName = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jsonl$/

/**
 * Whether a transcript shows that the folder read is not the one of projects. Further out, a project's folder, whose
 * name begins with a dash, stands below the first one, or a session's own transcript stands below the second. Further
 * in, the transcripts or their sub-agents' folder stand too near. Read as it is, such a folder would make one session of
 * many, and one client's file would send them all to that client.
 */
const isMisplaced = (parts: ReadonlyArray<string>): boolean => {
  const folders = A.dropRight(parts, 1)
  return (
    (folders.length !== 1 && O.exists(A.last(parts), (name) => sessionName.test(name))) ||
    A.some(A.drop(folders, 1), Str.startsWith("-")) ||
    A.contains(A.take(folders, 2), "subagents")
  )
}

/** A folder and the transcripts in it, or why it was not read. */
interface Listing {
  readonly folder: string
  readonly listed: Result.Result<ReadonlyArray<SessionFile>, string>
}

/**
 * The transcripts under a folder of projects: `<project>/<session>.jsonl` and all under `<project>/<session>/`. A link
 * in it that leads nowhere is one more folder that was not read, because listing the others says nothing about it.
 */
const transcriptsIn = Effect.fn("ClaudeThreads.transcriptsIn")(function* (
  projects: string
): Effect.fn.Return<ReadonlyArray<Listing>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const partsOf = (entry: string) => Str.split(entry, path.sep)
  const sessionFileOf = (entry: string): O.Option<SessionFile> => {
    const [, name, ...inner] = partsOf(entry)
    return O.map(O.fromUndefinedOr(name), (first) => {
      const isLoneChild = A.isReadonlyArrayEmpty(inner) && Str.startsWith("agent-")(first)
      const isMain = A.isReadonlyArrayEmpty(inner) && !isLoneChild
      return {
        file: path.join(projects, entry),
        session: Str.replace(/\.jsonl$/, "")(first),
        isMain,
        isLoneChild,
        copyOf: isMain ? entry : A.join(inner, path.sep)
      }
    })
  }

  const entries = yield* fs.readDirectory(projects, { recursive: true }).pipe(Effect.option)
  if (O.isNone(entries)) return [{ folder: projects, listed: Result.fail("it could not be listed") }]
  const transcripts = A.filter(entries.value, Str.endsWith(".jsonl"))
  if (A.some(transcripts, (entry) => isMisplaced(partsOf(entry))))
    return [
      {
        folder: projects,
        listed: Result.fail("it is not the folder right around the projects' own, so name that one")
      }
    ]
  const gone = yield* Effect.filter(
    // A project's folder, a session's and those right in one.
    A.filter(entries.value, (entry) => !Str.endsWith(".jsonl")(entry) && partsOf(entry).length <= 3),
    (entry) =>
      fs.exists(path.join(projects, entry)).pipe(
        Effect.map((isThere) => !isThere),
        Effect.orElseSucceed(() => true)
      ),
    { concurrency: 16 }
  )
  return [
    { folder: projects, listed: Result.succeed(A.filterMap(transcripts, Filter.fromPredicateOption(sessionFileOf))) },
    ...A.map(gone, (entry): Listing => ({
      folder: path.join(projects, entry),
      listed: Result.fail("it leads nowhere")
    }))
  ]
})

/**
 * A folder of projects, and how many sessions have a file in it, or why it was not read
 *
 * @category models
 */
export interface PlaceRead {
  readonly folder: string
  readonly sessions: Result.Result<number, string>
}

/**
 * The sessions of Claude Code as parts of threads, and how much of them could not be read
 *
 * @category models
 */
export interface ReadParts {
  readonly parts: ReadonlyArray<ThreadPart>
  readonly places: ReadonlyArray<PlaceRead>
  /** The sessions whose own transcript was read, and not a sub-agent's alone. */
  readonly transcripts: HashSet.HashSet<string>
  readonly unreadFiles: number
  readonly unreadLines: number
  readonly unreadRepositories: number
}

/**
 * Read every session under the folders of projects.
 *
 * **Details**
 *
 * A session that went on in another folder, or under another account, has files in both, and they are one part. Copies
 * of one file in several places count once, and what one of them alone shows counts. A folder that cannot be read is
 * named among the places and the others are read. What it holds may show a client in any session, so then each one
 * without a client's file is to sort. Git is asked once for each repository that a line ran in or that holds a file it
 * was given.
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
  ViewStopped,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const { home } = input
  const list = yield* withRealFolders(input.list)
  const shownIn = yield* makeShownIn({ list, home })
  const listings = yield* Effect.forEach(input.projects, transcriptsIn, { concurrency: 1 }).pipe(Effect.map(A.flatten))
  const files = A.flatMap(listings, ({ listed }) => Result.getOrElse(listed, () => A.empty<SessionFile>()))
  const isPlaceUnread = A.some(listings, ({ listed }) => Result.isFailure(listed))

  const showFile = Effect.fn("ClaudeThreads.showFile")(function* ({
    file,
    isMain
  }: SessionFile): Effect.fn.Return<
    { readonly shown: Shown; readonly isLaterHalf: boolean },
    SourceUnreadable,
    FileSystem.FileSystem
  > {
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
    const piece = Effect.fnUntraced(function* (
      from: number
    ): Effect.fn.Return<
      readonly [ReadonlyArray<{ readonly from: number; readonly lines: string }>, O.Option<number>],
      SourceUnreadable,
      FileSystem.FileSystem
    > {
      const whole = yield* readLines({ file, from })
      if (O.isSome(whole)) {
        const { bytes, cursor } = whole.value
        return [[{ from, lines: text(bytes) }], O.some(cursor).pipe(bytesCaptured, O.some)]
      }
      // What stands after the last newline is a line that was cut off, and it is judged as any other.
      const rest = yield* readRest({ file, from })
      const last = O.map(rest, (bytes) => ({ from, lines: text(bytes) }))
      return [O.toArray(last), O.none()]
    })
    const pieces = Stream.paginate(0, piece).pipe(
      Stream.map(({ from, lines }) => ({
        shown: shownIn({ lines, isMain }),
        isLaterHalf: from === 0 && isMain && beginsAtCompaction(lines)
      }))
    )
    const read = yield* Stream.runCollect(pieces)
    return { shown: Shown.sum(A.map(read, ({ shown }) => shown)), isLaterHalf: A.some(read, (one) => one.isLaterHalf) }
  })

  const read = yield* Effect.forEach(
    files,
    (one) =>
      Effect.all(
        { info: fs.stat(one.file).pipe(Effect.option), got: showFile(one).pipe(Effect.option) },
        { concurrency: 1 }
      ).pipe(Effect.map(({ info, got }) => ({ ...one, info, got }))),
    { concurrency: 1 }
  )
  const sessions = A.map(R.toEntries(A.groupBy(read, ({ session }) => session)), ([session, own]) => {
    const all = Shown.sum(A.map(own, shownOf))
    const sources = A.filter(all.sameThreadAs, (source) => source !== session)
    // A session can have a transcript in two folders, and one of them may hold what the other leaves out.
    const mains = A.filter(own, ({ isMain }) => isMain)
    const isHalf =
      A.isReadonlyArrayNonEmpty(mains) && A.every(mains, (one) => O.exists(one.got, ({ isLaterHalf }) => isLaterHalf))
    // What is left without the session's own transcript comes from sub-agents, and nobody knows what started them.
    const needsSource = isHalf || A.isReadonlyArrayEmpty(mains)
    return {
      session,
      own,
      mains,
      all,
      sameThreadAs: A.dedupe([...sources, ...A.filter(all.goesOnIn, (later) => later !== session)]),
      // Where the thread went on says nothing about what came before.
      isSourceMissing: needsSource && A.isReadonlyArrayEmpty(sources)
    }
  })

  const ownersOf = yield* makeFolderOwners({ list, home })
  const looked = yield* Effect.forEach(
    HashSet.fromIterable(
      A.flatMap(sessions, ({ all }) => [...A.map(all.ran, ({ folder }) => folder), ...all.opened, ...all.named])
    ),
    (at) => Effect.map(ownersOf(at), (found) => [at, found] as const),
    { concurrency: 16 }
  )
  const found = HashMap.fromIterable(looked)
  const signs = signsOf((at) => HashMap.get(found, at).pipe(O.getOrElse(() => ({ owners: [], unread: [] }))))
  /**
   * A session's own transcripts can hold the same lines, so they count as copies do. Its children's are added, each once.
   */
  const signsOfSession = ({ own, mains, isSourceMissing }: (typeof sessions)[number]) =>
    OwnerSigns.sum([
      ...A.match(mains, {
        onEmpty: () => [],
        onNonEmpty: (some) => [OwnerSigns.ofThread(A.map(some, (one) => signs(shownOf(one))))]
      }),
      ...A.map(byCopy(A.filter(own, ({ isMain }) => !isMain)), (copies) =>
        OwnerSigns.ofThread(A.map(copies, (one) => signs(shownOf(one))))
      ),
      ...(isSourceMissing ? [OwnerSigns.make({ doubts: [Doubt.Enum.HalfMissing] })] : []),
      ...(isPlaceUnread ? [OwnerSigns.make({ doubts: [Doubt.Enum.PartUnread] })] : [])
    ])

  return {
    parts: A.map(sessions, (one) => {
      const { session, own, all, sameThreadAs } = one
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
        sameThreadAs,
        startedBy: A.filter(all.startedBy, (starter) => starter !== session),
        signs: signsOfSession(one),
        // An older copy is shorter, so the longest is the file.
        size: A.reduce(
          A.map(byCopy(own), (copies) => A.max(A.map(copies, sizeOf), ByteSize.Order)),
          ByteSize.zero,
          ByteSize.sum
        ),
        changedAt: A.match(changes, {
          onEmpty: () => DateTime.makeUnsafe(0),
          onNonEmpty: A.max(DateTime.Order)
        }).pipe(DateTime.toUtc)
      })
    }),
    places: A.map(listings, ({ folder, listed }) => ({
      folder,
      sessions: Result.map(listed, (some) => HashSet.size(HashSet.fromIterable(A.map(some, ({ session }) => session))))
    })),
    transcripts: HashSet.fromIterable(
      A.map(
        A.filter(read, ({ isMain, got }) => isMain && O.isSome(got)),
        ({ session }) => session
      )
    ),
    unreadFiles: A.countBy(read, ({ got }) => O.isNone(got)),
    unreadLines: Num.sumAll(
      A.flatMap(sessions, ({ own }) =>
        A.map(byCopy(own), (copies) =>
          A.max(
            A.map(copies, (one) => shownOf(one).unread),
            Num.Order
          )
        )
      )
    ),
    unreadRepositories: A.dedupe(A.flatMap(looked, ([, { unread }]) => unread)).length
  }
})
