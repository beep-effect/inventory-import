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
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import { readPieces } from "./CaptureFile.task.ts"
import type { Beginning } from "./ClaudeLine.schema.ts"
import type { Looked } from "./FileReadings.schema.ts"
import { FileRead } from "./FileReadings.schema.ts"
import type { FileReadings } from "./FileReadings.task.ts"
import { readAnew } from "./FileReadings.task.ts"
import { makeFolderOwners, withRealFolders } from "./FolderOwners.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { namesPrivateModel } from "./PrivateModels.rules.ts"
import { lookAt, nextModelIsPrivate } from "./PrivateModels.task.ts"
import type { StarterCounts, WordsMatch } from "./ThreadLinks.rules.ts"
import { linkThreads } from "./ThreadLinks.rules.ts"
import { Shown, beginningOf, makeShownIn, signsOf } from "./ThreadSigns.rules.ts"
import { ThreadPart } from "./Threads.rules.ts"

/**
 * A session's own transcript, or one of its children's. Those stand in a folder with its name. Older versions wrote a
 * sub-agent's beside its parent's, as `agent-<id>.jsonl`, and only its lines name the parent.
 */
interface SessionFile {
  /** The folder of projects that it was found under. */
  readonly projects: string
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

/** What a file shows that is not looked into. */
const unseen = FileRead.make({ shown: Shown.sum([]), beginning: O.none(), isPrivate: false })

/** What a file shows that names no model yet: whose words it holds, and where they go on. */
const linksAlone = ({ holds, hidesSource, goesOnIn, marks }: Looked): FileRead =>
  Struct.assign(unseen, {
    shown: Struct.assign(unseen.shown, {
      doubts: hidesSource ? [Doubt.Enum.HalfMissing] : [],
      sameThreadAs: holds,
      goesOnIn,
      compactions: marks
    })
  })

/** What a file showed, or the doubt alone where it could not be read. */
const shownOf = ({ got }: { readonly got: O.Option<{ readonly shown: Shown }> }): Shown =>
  O.match(got, { onNone: () => Shown.unread, onSome: ({ shown }) => shown })

/** How large a file is, or nothing where the machine does not say. */
const sizeOf = ({ info }: { readonly info: O.Option<FileSystem.File.Info> }): ByteSize.ByteSize =>
  O.match(info, { onNone: () => ByteSize.zero, onSome: ({ size }) => size })

/** The transcript as the machine described it before it was read, or nothing where it did not. */
const transcriptSeen = ({
  projects,
  file,
  info
}: SessionFile & { readonly info: O.Option<FileSystem.File.Info> }): ReadonlyArray<TranscriptSeen> =>
  O.toArray(
    info.pipe(
      O.map(({ size, mtime }) => ({
        projects,
        file,
        size: Number(ByteSize.toBigInt(size)),
        changedAt: O.match(mtime, { onNone: () => 0, onSome: (at) => at.getTime() })
      }))
    )
  )

/** The folder that a session's own transcripts begin in, then all the others by how many lines ran there. */
const foldersInOrder = (ran: { readonly began: Shown["ran"]; readonly all: Shown["ran"] }): ReadonlyArray<string> =>
  A.dedupe(
    A.map(
      [...A.take(ran.began, 1), ...A.sortWith(ran.all, ({ lines }) => lines, Order.flip(Num.Order))],
      ({ folder }) => folder
    )
  )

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

/** That a session holds words of another one, its source. */
interface Copy {
  readonly session: string
  readonly source: string
}

/** Some sessions, and those that hold words of one of them, however far back. */
const withThoseAfter = (input: {
  readonly copies: ReadonlyArray<Copy>
  readonly known: HashSet.HashSet<string>
}): HashSet.HashSet<string> => {
  const { copies, known } = input
  const further = HashSet.union(
    known,
    HashSet.fromIterable(
      A.map(
        A.filter(copies, ({ source }) => HashSet.has(known, source)),
        ({ session }) => session
      )
    )
  )
  return HashSet.size(further) === HashSet.size(known) ? known : withThoseAfter({ copies, known: further })
}

/**
 * The sessions that say they hold the words of one that has no transcript here or that they do not name, and those that
 * hold the words of one of them, however far back.
 */
const withoutSource = (input: {
  readonly files: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
  readonly copies: ReadonlyArray<Copy>
}): HashSet.HashSet<string> => {
  const { files, copies } = input
  const here = HashSet.fromIterable(
    A.map(
      A.filter(files, ({ isMain, isLoneChild }) => isMain || isLoneChild),
      ({ session }) => session
    )
  )
  const isCut = (one: (typeof files)[number]) => {
    const { doubts, sameThreadAs } = shownOf(one)
    return (
      A.contains(doubts, Doubt.Enum.HalfMissing) ||
      A.some(sameThreadAs, (source) => source !== one.session && !HashSet.has(here, source))
    )
  }
  return withThoseAfter({
    copies,
    known: HashSet.fromIterable(A.map(A.filter(files, isCut), ({ session }) => session))
  })
}

/**
 * The sessions that are left out: those in which a private model ran, and those that hold what was said in one of them,
 * however far back. Of the others, those whose source is gone.
 *
 * One file is enough: a session goes with its sub-agents, and with its copies in the other places. A session that began
 * at a compaction holds a summary of what came before, whoever holds the mark of it. So does one that another transcript
 * says it goes on in.
 */
const leftOutAmong = Effect.fn("ClaudeThreads.leftOutAmong")(function* (input: {
  readonly files: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
  readonly models: PrivateModelList
  readonly readings: FileReadings
}): Effect.fn.Return<
  { readonly withheld: HashSet.HashSet<string>; readonly sourceGone: HashSet.HashSet<string> },
  never,
  FileSystem.FileSystem
> {
  const { files, models, readings } = input
  const isPrivate = ({ got }: { readonly got: O.Option<FileRead> }) => O.exists(got, (read) => read.isPrivate)
  const [open, own] = A.partition(files, (one) => (isPrivate(one) ? Result.fail(one) : Result.succeed(one)))
  const begun = A.filterMap(
    A.filter(open, ({ isMain }) => isMain),
    Filter.fromPredicateOption((one) => O.map(compactionOf(one), (mark) => ({ mark, session: one.session })))
  )
  const told = yield* Effect.forEach(
    A.filter(own, ({ isMain }) => isMain),
    // One that can no longer be read is private all the same, and only what follows from it is not known.
    ({ file, session }) =>
      readings.looked({ file, read: lookAt({ file, from: 0, session, models }) }).pipe(Effect.option),
    { concurrency: 1 }
  ).pipe(Effect.map(A.getSomes))
  const privateMarks = HashSet.fromIterable(A.flatMap(told, ({ marks }) => marks))
  // Only a session with a file is counted.
  const here = HashSet.fromIterable(A.map(files, ({ session }) => session))
  const isHere = (session: string) => HashSet.has(here, session)
  const holders = holdersOf(open)
  const copies = [
    ...A.flatMap(open, (one) => A.map(shownOf(one).sameThreadAs, (source) => ({ session: one.session, source }))),
    ...A.flatMap(open, (one) =>
      A.map(A.filter(shownOf(one).goesOnIn, isHere), (session) => ({ session, source: one.session }))
    ),
    ...A.flatMap(begun, ({ session, mark }) =>
      A.map(holders.pipe(HashMap.get(mark), O.getOrElse(A.empty<Holder>)), (holder) => ({
        session,
        source: holder.session
      }))
    )
  ]
  const withheld = withThoseAfter({
    copies,
    known: HashSet.fromIterable([
      ...A.map(own, ({ session }) => session),
      ...A.flatMap(own, (one) => shownOf(one).sameThreadAs),
      ...A.filter(
        A.flatMap(told, ({ goesOnIn }) => goesOnIn),
        isHere
      ),
      ...A.map(
        A.filter(begun, ({ mark }) => HashSet.has(privateMarks, mark)),
        ({ session }) => session
      )
    ])
  })
  return { withheld, sourceGone: HashSet.difference(withoutSource({ files, copies }), withheld) }
})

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
        projects,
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
 * A transcript of a session as it was before it was read
 *
 * @category models
 */
export interface TranscriptSeen {
  /** The folder of projects that it was found under. */
  readonly projects: string
  readonly file: string
  readonly size: number
  /** When it last changed, in milliseconds. */
  readonly changedAt: number
}

/**
 * Where a session stands on this machine and which folders it ran in
 *
 * @category models
 */
export interface SessionSeen {
  readonly session: string
  readonly transcripts: ReadonlyArray<TranscriptSeen>
  /** The folder it began in, then the others by how many lines ran there, each with the remotes of its repository. */
  readonly ran: ReadonlyArray<{ readonly folder: string; readonly remotes: ReadonlyArray<string> }>
}

/**
 * The sessions of Claude Code as parts of threads, and how much of them could not be read
 *
 * @category models
 */
export interface ReadParts {
  readonly parts: ReadonlyArray<ThreadPart>
  /** What stands on this machine of each part, in the same order. */
  readonly sessions: ReadonlyArray<SessionSeen>
  readonly places: ReadonlyArray<PlaceRead>
  /** The sessions whose own transcript was read, and not a sub-agent's alone. */
  readonly transcripts: HashSet.HashSet<string>
  /** How many sessions were left out because a private model ran in them. */
  readonly withheld: number
  /** How many sessions were left out because one whose words they hold has no transcript here. */
  readonly sourceGone: number
  /** How many sessions were not looked into because no line of them names a model yet. */
  readonly waiting: number
  readonly unreadFiles: number
  readonly unreadLines: number
  readonly unreadRepositories: number
  /** What was found of the starters that no line names. */
  readonly starters: StarterCounts
  /** The sessions that follow a starter by their first message alone. */
  readonly matches: ReadonlyArray<WordsMatch>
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
  readonly models: PrivateModelList
  readonly home: string
  /** What earlier runs read. Without it every file is read. */
  readonly readings?: FileReadings
}): Effect.fn.Return<
  ReadParts,
  ViewStopped,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const { home, models, readings = readAnew } = input
  const list = yield* withRealFolders(input.list)
  const shownIn = yield* makeShownIn({ list, home })
  const listings = yield* Effect.forEach(input.projects, transcriptsIn, { concurrency: 1 }).pipe(Effect.map(A.flatten))
  const files = A.flatMap(listings, ({ listed }) => Result.getOrElse(listed, () => A.empty<SessionFile>()))
  const isPlaceUnread = A.some(listings, ({ listed }) => Result.isFailure(listed))

  const showFile = Effect.fn("ClaudeThreads.showFile")(function* ({
    file,
    isMain,
    isLoneChild
  }: SessionFile): Effect.fn.Return<FileRead, SourceUnreadable, FileSystem.FileSystem> {
    // The first message can stand in a later piece, after a long line. Once it is found, no other piece is looked at.
    const pieces = readPieces(file).pipe(
      Stream.mapAccum(
        () => !isMain,
        (isSettled, lines): readonly [boolean, ReadonlyArray<FileRead>] => {
          if (namesPrivateModel({ lines, models })) {
            // Only its lines say whose a sub-agent's file beside its parent is.
            const { sameThreadAs } = isLoneChild ? shownIn({ lines, isMain }) : unseen.shown
            const shown = Struct.assign(unseen.shown, { sameThreadAs })
            return [true, [Struct.assign(unseen, { shown, isPrivate: true })]]
          }
          const beginning = isSettled ? O.none<Beginning>() : beginningOf(lines)
          return [
            isSettled || O.isSome(beginning),
            [FileRead.make({ shown: shownIn({ lines, isMain }), beginning, isPrivate: false })]
          ]
        }
      ),
      Stream.takeUntil(({ isPrivate }) => isPrivate)
    )
    const read = yield* Stream.runCollect(pieces)
    return FileRead.make({
      shown: Shown.sum(A.map(read, ({ shown }) => shown)),
      beginning: A.findFirst(read, ({ beginning }) => beginning),
      isPrivate: A.some(read, ({ isPrivate }) => isPrivate)
    })
  })

  // Whose the words of a session are is only known once a line names a model. Until then nothing else is looked at.
  const judged = yield* Effect.forEach(
    files,
    (one) =>
      readings.model({ file: one.file, read: nextModelIsPrivate({ file: one.file, from: 0, models }) }).pipe(
        Effect.option,
        Effect.map((first) => ({ ...one, first }))
      ),
    { concurrency: 1 }
  )
  const sessionsWhere = (isMeant: (first: O.Option<O.Option<boolean>>) => boolean) =>
    HashSet.fromIterable(
      A.map(
        A.filter(judged, ({ first }) => isMeant(first)),
        ({ session }) => session
      )
    )
  // A transcript that could not be read may name one, so its session is not among those that wait.
  const waiting = HashSet.difference(
    sessionsWhere(O.exists(O.isNone)),
    sessionsWhere((first) => !O.exists(first, O.isNone))
  )
  const looked = yield* Effect.forEach(
    judged,
    (one) =>
      Effect.all(
        {
          info: fs.stat(one.file).pipe(Effect.option),
          got: HashSet.has(waiting, one.session)
            ? readings
                .looked({ file: one.file, read: lookAt({ ...one, from: 0, models }) })
                .pipe(Effect.map(linksAlone), Effect.option)
            : readings.read({ file: one.file, read: showFile(one) }).pipe(Effect.option)
        },
        { concurrency: 1 }
      ).pipe(Effect.map(({ info, got }) => ({ ...one, info, got }))),
    { concurrency: 1 }
  )
  const { withheld, sourceGone } = yield* leftOutAmong({ files: looked, models, readings })
  const leftOut = HashSet.union(withheld, sourceGone)
  const open = A.filter(looked, ({ session }) => !HashSet.has(leftOut, session))
  const heldBack = HashSet.union(waiting, sourceGone)
  const stillWaiting = HashSet.difference(waiting, leftOut)
  const read = A.filter(open, ({ session }) => !HashSet.has(waiting, session))
  const holders = holdersOf(read)
  const holding = (mark: string) =>
    holders.pipe(
      HashMap.get(mark),
      O.getOrElse(() => A.empty<Holder>())
    )
  // A source that names no model yet shows as little as one that holds no message.
  const silent = silentAmong(open)
  const sessions = A.map(R.toEntries(A.groupBy(read, ({ session }) => session)), ([session, own]) => {
    const all = Shown.sum(A.map(own, shownOf))
    const sources = A.filter(all.sameThreadAs, (source) => source !== session)
    // One that waits is no part yet, so what goes on in it is looked for by a later count.
    const goesOnIn = A.filter(all.goesOnIn, (later) => later !== session && !HashSet.has(heldBack, later))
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

  const { ownersOf, remotesOf } = yield* makeFolderOwners({ list, home })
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
  const { parts, starters, matches } = linkThreads(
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

  const seen = yield* Effect.forEach(
    sessions,
    ({ session, own, mains, all }) =>
      Effect.map(
        Effect.forEach(
          foldersInOrder({ began: Shown.sum(A.map(mains, shownOf)).ran, all: all.ran }),
          (folder) => Effect.map(remotesOf(folder), (remotes) => ({ folder, remotes })),
          { concurrency: 1 }
        ),
        (ran): SessionSeen => ({ session, transcripts: A.flatMap(own, transcriptSeen), ran })
      ),
    { concurrency: 16 }
  )

  return {
    parts,
    sessions: seen,
    starters,
    matches,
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
    sourceGone: HashSet.size(sourceGone),
    waiting: HashSet.size(stillWaiting),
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
