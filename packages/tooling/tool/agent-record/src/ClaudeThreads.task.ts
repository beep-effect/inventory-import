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
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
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
import type { Beginning } from "./ClaudeLine.schema.ts"
import { makeFolderOwners, withRealFolders } from "./FolderOwners.task.ts"
import { namesPrivateModel } from "./PrivateModels.rules.ts"
import type { StarterCounts } from "./ThreadLinks.rules.ts"
import { linkThreads } from "./ThreadLinks.rules.ts"
import { Shown, beginningOf, makeShownIn, signsOf } from "./ThreadSigns.rules.ts"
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

/** What the reading of a file gave. Only a session's own transcript has a beginning that counts. */
interface FileRead {
  readonly shown: Shown
  readonly beginning: O.Option<Beginning>
  /** Whether a line names a private model. Then nothing else that the file holds is looked into. */
  readonly isPrivate: boolean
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

/** A session that holds the mark of a compaction, and whether it holds what was said before it too. */
interface Holder {
  readonly session: string
  readonly isOriginal: boolean
}

const compactionOf = ({ got }: { readonly got: O.Option<FileRead> }): O.Option<string> =>
  got.pipe(
    O.flatMap(({ beginning }) => beginning),
    O.flatMap(({ compaction }) => compaction)
  )

const isLaterHalf = ({ got }: { readonly got: O.Option<FileRead> }): boolean =>
  got.pipe(
    O.flatMap(({ beginning }) => beginning),
    O.exists((beginning) => beginning.isLaterHalf)
  )

/** Whether a transcript can hold how its session began. One that was read and has no first message does not. */
const canBegin = ({ got }: { readonly got: O.Option<FileRead> }): boolean =>
  O.match(got, {
    onNone: () => true,
    onSome: ({ beginning }) => O.exists(beginning, ({ opening }) => O.isSome(opening))
  })

const beganAt = ({ got }: { readonly got: O.Option<FileRead> }): O.Option<DateTime.Utc> =>
  got.pipe(
    O.flatMap(({ beginning }) => beginning),
    O.flatMap(({ at }) => at)
  )

/**
 * Whether all that a session's own transcripts hold comes after a compaction. One that begins with a message is the
 * beginning, unless a half has a time and nobody can say that the message is as old. The time of a half that follows
 * another transcript counts too, because the one that it follows may have none.
 */
const beginsHalfway = (input: {
  readonly mains: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
  /** Those of them that follow no other. */
  readonly starts: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
}): boolean => {
  const { mains, starts } = input
  const first = pipe(
    A.filter(mains, isLaterHalf),
    A.filterMap(Filter.fromPredicateOption(beganAt)),
    A.sort(DateTime.Order),
    A.head
  )
  return (
    A.some(starts, isLaterHalf) &&
    A.every(A.filter(starts, canBegin), (one) =>
      O.exists(first, (half) => !O.exists(beganAt(one), DateTime.isLessThanOrEqualTo(half)))
    )
  )
}

/** The sessions that hold each mark. Claude Code copies a mark as it is into the file that goes on from it. */
const holdersOf = (
  files: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
): HashMap.HashMap<string, ReadonlyArray<Holder>> =>
  HashMap.fromIterable(
    R.toEntries(
      A.groupBy(
        A.flatMap(files, (one) => {
          const first = compactionOf(one)
          return A.map(shownOf(one).compactions, (mark) => ({
            mark,
            session: one.session,
            isOriginal: !O.contains(first, mark)
          }))
        }),
        ({ mark }) => mark
      )
    )
  )

/** Those without a time come last. Where the times are the same, a message comes before a later half. */
const byStart = Order.combineAll([
  Order.mapInput(Order.Boolean, ({ at }: Beginning) => O.isNone(at)),
  Order.mapInput(O.makeOrder(DateTime.Order), ({ at }: Beginning) => at),
  Order.mapInput(Order.Boolean, ({ isLaterHalf: isHalf }: Beginning) => isHalf)
])

/** How each of a session's transcripts begins, the earliest first. One that holds no message shows nothing of it. */
const beginningsOf = (files: ReadonlyArray<{ readonly got: O.Option<FileRead> }>): ReadonlyArray<Beginning> =>
  A.sort(
    A.filterMap(
      files,
      Filter.fromPredicateOption(({ got }) => O.flatMap(got, ({ beginning }) => beginning))
    ),
    byStart
  )

/** Whether nobody can say which message came first: the transcripts begin with several, and one has no time. */
const areUnordered = (beginnings: ReadonlyArray<Beginning>): boolean => {
  const openings = A.filterMap(
    beginnings,
    Filter.fromPredicateOption(({ opening }) => opening)
  )
  return (
    A.some(openings, ({ at }) => O.isNone(at)) &&
    HashSet.size(HashSet.fromIterable(A.map(openings, ({ words }) => words))) > 1
  )
}

/**
 * A session's own transcripts without each later half that follows another of them. That one holds the mark which the
 * half begins at and what came before it, so it is older, whatever their times say. Where each follows another one, none
 * of them is the first, and all are kept.
 */
const withoutFollowers = <File extends { readonly got: O.Option<FileRead> }>(
  mains: ReadonlyArray<File>
): ReadonlyArray<File> => {
  const originals = HashSet.fromIterable(
    A.flatMap(mains, (one) => {
      const first = compactionOf(one)
      return A.filter(shownOf(one).compactions, (mark) => !O.contains(first, mark))
    })
  )
  const starts = A.filter(mains, (one) => !O.exists(compactionOf(one), (mark) => HashSet.has(originals, mark)))
  return A.isReadonlyArrayNonEmpty(starts) ? starts : mains
}

/** The sessions whose own transcripts were all read and hold no message and no compaction. */
const silentAmong = (
  files: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
): HashSet.HashSet<string> => {
  const isSilent = ({ got }: { readonly got: O.Option<FileRead> }) =>
    O.exists(got, ({ beginning }) => O.isNone(beginning))
  return pipe(
    A.filter(files, ({ isMain }) => isMain),
    A.groupBy(({ session }) => session),
    R.filter((mains) => A.every(mains, isSilent)),
    R.keys,
    HashSet.fromIterable
  )
}

/** Whether only its sub-agents' files show anything of a session. Nobody knows what started those. */
const isLeftToChildren = (own: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>): boolean =>
  A.some(own, ({ isMain }) => !isMain) && !A.some(own, (one) => one.isMain && canBegin(one))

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
  /** How many sessions were left out because a private model ran in them. */
  readonly withheld: number
  readonly unreadFiles: number
  readonly unreadLines: number
  readonly unreadRepositories: number
  /** What was found of the starters that no line names. */
  readonly starters: StarterCounts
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
 * A transcript that begins at a compaction belongs with the session that holds the mark of it, whichever folder that is
 * in. The starter of a thread that T3 Code started is found by its words.
 *
 * @see {@link linkThreads} for how a starter is found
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
  }: SessionFile): Effect.fn.Return<FileRead, SourceUnreadable, FileSystem.FileSystem> {
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
    const piece = Effect.fnUntraced(function* (
      from: number
    ): Effect.fn.Return<readonly [ReadonlyArray<string>, O.Option<number>], SourceUnreadable, FileSystem.FileSystem> {
      const whole = yield* readLines({ file, from })
      if (O.isSome(whole)) {
        const { bytes, cursor } = whole.value
        return [[text(bytes)], O.some(cursor).pipe(bytesCaptured, O.some)]
      }
      // What stands after the last newline is a line that was cut off, and it is judged as any other.
      const rest = yield* readRest({ file, from })
      return [rest.pipe(O.map(text), O.toArray), O.none()]
    })
    // The first message can stand in a later piece, after a long line. Once it is found, no other piece is looked at.
    const pieces = Stream.paginate(0, piece).pipe(
      Stream.mapAccum(
        () => !isMain,
        (isSettled, lines): readonly [boolean, ReadonlyArray<FileRead>] => {
          if (namesPrivateModel(lines)) return [true, [{ shown: Shown.sum([]), beginning: O.none(), isPrivate: true }]]
          const beginning = isSettled ? O.none<Beginning>() : beginningOf(lines)
          return [
            isSettled || O.isSome(beginning),
            [{ shown: shownIn({ lines, isMain }), beginning, isPrivate: false }]
          ]
        }
      ),
      Stream.takeUntil(({ isPrivate }) => isPrivate)
    )
    const read = yield* Stream.runCollect(pieces)
    return {
      shown: Shown.sum(A.map(read, ({ shown }) => shown)),
      beginning: A.findFirst(read, ({ beginning }) => beginning),
      isPrivate: A.some(read, ({ isPrivate }) => isPrivate)
    }
  })

  const looked = yield* Effect.forEach(
    files,
    (one) =>
      Effect.all(
        { info: fs.stat(one.file).pipe(Effect.option), got: showFile(one).pipe(Effect.option) },
        { concurrency: 1 }
      ).pipe(Effect.map(({ info, got }) => ({ ...one, info, got }))),
    { concurrency: 1 }
  )
  // One file is enough: a session goes with its sub-agents, and with its copies in the other places.
  const withheld = HashSet.fromIterable(
    A.map(
      A.filter(looked, ({ got }) => O.exists(got, ({ isPrivate }) => isPrivate)),
      ({ session }) => session
    )
  )
  const read = A.filter(looked, ({ session }) => !HashSet.has(withheld, session))
  const holders = holdersOf(read)
  const holding = (mark: string) =>
    holders.pipe(
      HashMap.get(mark),
      O.getOrElse(() => A.empty<Holder>())
    )
  const silent = silentAmong(read)
  const sessions = A.map(R.toEntries(A.groupBy(read, ({ session }) => session)), ([session, own]) => {
    const all = Shown.sum(A.map(own, shownOf))
    const sources = A.filter(all.sameThreadAs, (source) => source !== session)
    const goesOnIn = A.filter(all.goesOnIn, (later) => later !== session)
    // A session can have a transcript in two folders, and one of them may hold what the other leaves out.
    const mains = A.filter(own, ({ isMain }) => isMain)
    const starts = withoutFollowers(mains)
    const isHalf = beginsHalfway({ mains, starts })
    const beginnings = beginningsOf(starts)
    const needsSource = isHalf || isLeftToChildren(own)
    const marked = A.filter(
      A.map(A.flatMap(all.compactions, holding), (holder) => holder.session),
      (other) => other !== session
    )
    // Another later half of the same thread holds the mark too, and says as little about what came before. Two of its own
    // transcripts can begin at two marks, and then each of them needs its first half, which none of its own holds.
    const isFirstHalf = (holder: Holder) => holder.isOriginal && holder.session !== session
    const hasFirstHalf =
      isHalf &&
      A.every(A.filter(starts, isLaterHalf), (one) =>
        O.exists(compactionOf(one), (mark) => A.some(holding(mark), isFirstHalf))
      )
    const hasSource = A.isReadonlyArrayNonEmpty(sources) || hasFirstHalf
    return {
      session,
      own,
      mains,
      all,
      sameThreadAs: A.dedupe([...sources, ...marked, ...goesOnIn]),
      goesOnIn,
      hasSource,
      beginning: A.head(beginnings),
      isUnordered: areUnordered(beginnings),
      // Where the thread went on says nothing about what came before, and neither does a source that holds nothing.
      isSourceMissing: needsSource && !hasFirstHalf && A.every(sources, (source) => HashSet.has(silent, source))
    }
  })

  const ownersOf = yield* makeFolderOwners({ list, home })
  const asked = yield* Effect.forEach(
    HashSet.fromIterable(
      A.flatMap(sessions, ({ all }) => [...A.map(all.ran, ({ folder }) => folder), ...all.opened, ...all.named])
    ),
    (at) => Effect.map(ownersOf(at), (found) => [at, found] as const),
    { concurrency: 16 }
  )
  const found = HashMap.fromIterable(asked)
  const signs = signsOf((at) => HashMap.get(found, at).pipe(O.getOrElse(() => ({ owners: [], unread: [] }))))
  /**
   * A session's own transcripts can hold the same lines, so they count as copies do. Its children's are added, each once.
   */
  const signsOfSession = ({ own, mains, isSourceMissing, isUnordered }: (typeof sessions)[number]) =>
    OwnerSigns.sum([
      ...A.match(mains, {
        onEmpty: () => [],
        onNonEmpty: (some) => [OwnerSigns.ofThread(A.map(some, (one) => signs(shownOf(one))))]
      }),
      ...A.map(byCopy(A.filter(own, ({ isMain }) => !isMain)), (copies) =>
        OwnerSigns.ofThread(A.map(copies, (one) => signs(shownOf(one))))
      ),
      ...(isSourceMissing ? [OwnerSigns.make({ doubts: [Doubt.Enum.HalfMissing] })] : []),
      ...(isUnordered ? [OwnerSigns.make({ doubts: [Doubt.Enum.StarterUnknown] })] : []),
      ...(isPlaceUnread ? [OwnerSigns.make({ doubts: [Doubt.Enum.PartUnread] })] : [])
    ])

  const goneOnIn = HashSet.fromIterable(A.flatMap(sessions, ({ goesOnIn }) => goesOnIn))
  const { parts, starters } = linkThreads(
    A.map(sessions, (one) => {
      const { session, own, beginning, all, sameThreadAs, hasSource } = one
      const infos = A.filterMap(
        own,
        Filter.fromPredicateOption(({ info }) => info)
      )
      const changes = A.filterMap(
        infos,
        Filter.fromPredicateOption(({ mtime }) => O.flatMap(mtime, DateTime.make))
      )
      const part = ThreadPart.make({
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
      return {
        part,
        opening: O.flatMap(beginning, ({ opening }) => opening),
        told: all.told,
        hasSource: hasSource || HashSet.has(goneOnIn, session)
      }
    })
  )

  return {
    parts,
    starters,
    places: A.map(listings, ({ folder, listed }) => ({
      folder,
      sessions: Result.map(listed, (some) => HashSet.size(HashSet.fromIterable(A.map(some, ({ session }) => session))))
    })),
    transcripts: HashSet.fromIterable(
      A.map(
        A.filter(looked, ({ isMain, got }) => isMain && O.isSome(got)),
        ({ session }) => session
      )
    ),
    withheld: HashSet.size(withheld),
    unreadFiles: A.countBy(looked, ({ got }) => O.isNone(got)),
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
    unreadRepositories: A.dedupe(A.flatMap(asked, ([, { unread }]) => unread)).length
  }
})
