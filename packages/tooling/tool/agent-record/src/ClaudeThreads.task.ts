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
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt } from "@beep/agent-record-model/Placement"

import { bytesCaptured, readLines, readRest } from "./CaptureFile.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import type { FolderOwners } from "./ThreadSigns.rules.ts"
import { Shown, beginsAtCompaction, makeShownIn, remoteName, signsOf } from "./ThreadSigns.rules.ts"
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
        return O.map(O.fromUndefinedOr(name), (first): SessionFile => {
          const isLoneChild = A.isReadonlyArrayEmpty(inner) && Str.startsWith("agent-")(first)
          return {
            file: path.join(projects, entry),
            session: Str.replace(/\.jsonl$/, "")(first),
            isMain: A.isReadonlyArrayEmpty(inner) && !isLoneChild,
            isLoneChild
          }
        })
      })
    )
  )
})

/** The remotes of a repository, or none when git could not read it. */
const remotesOf = (repository: string) =>
  runOutcomeReader({
    program: "git",
    cwd: repository,
    // It only reads the settings, so whose files they are does not matter.
    args: ["-c", "safe.directory=*", "remote", "-v"]
  }).pipe(
    Effect.map((lines) =>
      A.dedupe(
        A.filterMap(
          Str.split(lines, "\n"),
          Filter.fromPredicateOption((line) =>
            pipe(O.fromNullishOr(/^\S+\s+(.+?) \((?:fetch|push)\)/.exec(line)?.[1]), O.flatMap(remoteName))
          )
        )
      )
    ),
    Effect.option
  )

/**
 * Make the finder of the repository that a path is in. It walks up from the path, so one that is gone, as a deleted
 * worktree is, belongs to the repository around it. Each folder is looked at once.
 */
const makeRepositoryOf = Effect.fnUntraced(function* (): Effect.fn.Return<
  (at: string) => Effect.Effect<O.Option<string>>,
  never,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const known = MutableHashMap.empty<string, O.Option<string>>()
  const repositoryOf = (at: string): Effect.Effect<O.Option<string>> =>
    O.match(known.pipe(MutableHashMap.get(at)), {
      onSome: Effect.succeed,
      onNone: () =>
        fs.exists(path.join(at, ".git")).pipe(
          Effect.orElseSucceed(() => false),
          Effect.flatMap((isRoot) => {
            if (isRoot) return Effect.succeedSome(at)
            const parent = path.dirname(at)
            return parent === at ? Effect.succeedNone : repositoryOf(parent)
          }),
          Effect.tap((found) => Effect.sync(() => MutableHashMap.set(known, at, found)))
        )
    })
  return repositoryOf
})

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
 * asked once for each repository that a line ran in or that holds a file it was given.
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
    const got = A.filterMap(
      own,
      Filter.fromPredicateOption(({ got }) => got)
    )
    const shown = Shown.sum([
      ...A.map(got, (one) => one.shown),
      ...(A.some(own, (one) => O.isNone(one.got)) ? [Shown.unread] : [])
    ])
    const sameThreadAs = A.filter(shown.sameThreadAs, (source) => source !== session)
    // A session can have a transcript in two folders, and one of them may hold what the other leaves out.
    const mains = A.filter(own, ({ isMain }) => isMain)
    const isHalf =
      A.isReadonlyArrayNonEmpty(mains) && A.every(mains, (one) => O.exists(one.got, ({ isLaterHalf }) => isLaterHalf))
    const needsOther = isHalf || A.some(own, ({ isLoneChild }) => isLoneChild)
    return {
      session,
      own,
      sameThreadAs,
      shown:
        needsOther && A.isReadonlyArrayEmpty(sameThreadAs)
          ? Shown.make({ ...shown, doubts: A.append(shown.doubts, Doubt.Enum.HalfMissing) })
          : shown
    }
  })

  const repositoryOf = yield* makeRepositoryOf()
  const paths = HashSet.fromIterable(
    A.flatMap(sessions, ({ shown }) => [...A.map(shown.ran, ({ folder }) => folder), ...shown.opened])
  )
  const placed = yield* Effect.forEach(
    paths,
    (one) => Effect.map(repositoryOf(one), (repository) => [one, repository] as const),
    { concurrency: 32 }
  )
  const repositories = HashMap.fromIterable(placed)
  const ofRemote = OwnerList.ofRemote(input.list)
  const asked = yield* Effect.forEach(
    HashSet.fromIterable(A.getSomes(A.map(placed, ([, repository]) => repository))),
    (repository) =>
      Effect.map(remotesOf(repository), (remotes): readonly [string, FolderOwners] => [
        repository,
        O.match(remotes, {
          onNone: () => ({ owners: [], isRead: false }),
          onSome: (names) => ({ owners: A.getSomes(A.map(names, ofRemote)), isRead: true })
        })
      ]),
    { concurrency: 8 }
  )
  const ownersOf = HashMap.fromIterable(asked)
  const ofPath = OwnerList.ofPath(input.list)
  const signs = signsOf((folder) => {
    const listed = O.toArray(ofPath(folder))
    return pipe(
      HashMap.get(repositories, folder),
      O.flatten,
      O.flatMap((repository) => HashMap.get(ownersOf, repository)),
      O.match({
        onNone: () => ({ owners: listed, isRead: true }),
        onSome: ({ owners, isRead }) => ({ owners: A.appendAll(listed, owners), isRead })
      })
    )
  })

  return {
    parts: A.map(sessions, ({ session, own, shown, sameThreadAs }) => {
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
    unreadFiles: A.countBy(read, ({ got }) => O.isNone(got)),
    unreadLines: Num.sumAll(A.map(sessions, ({ shown }) => shown.unread))
  }
})
