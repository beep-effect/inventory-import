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
import * as Eq from "effect/Equal"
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
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { Sha256 } from "@beep/agent-record-model/Common"
import { OwnerList } from "@beep/agent-record-model/Owner"
import type { PlacementRule } from "@beep/agent-record-model/Placement"
import { Doubt, OwnerSigns, Placement } from "@beep/agent-record-model/Placement"
import { FileType } from "@beep/schema/FileType"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { proofOf, readPieces } from "./CaptureFile.task.ts"
import type { Beginning } from "./ClaudeLine.schema.ts"
import type { FileProof, Looked } from "./FileReadings.schema.ts"
import { FileRead } from "./FileReadings.schema.ts"
import type { FileReadings } from "./FileReadings.task.ts"
import { readAnew } from "./FileReadings.task.ts"
import { makeFolderOwners, withRealFolders } from "./FolderOwners.task.ts"
import type { DoubtedPlace, MyPlace } from "./HeldVerdicts.rules.ts"
import { makeHeldVerdicts, makePrivatePlaces } from "./HeldVerdicts.rules.ts"
import { Learnt, LearntFile, LearntSession, LearntVerdict, LearntWords, PrivatePlace } from "./Learnt.schema.ts"
import type { SessionNow } from "./LearntSessions.rules.ts"
import type { Recalled } from "./LearntSessions.rules.ts"
import { learntNow, matchWith, recallAmong, shownBefore } from "./LearntSessions.rules.ts"
import type { CountedLines } from "./LinesOnce.rules.ts"
import type { FileRan } from "./LinesOnce.task.ts"
import { countLines, readingOf } from "./LinesOnce.task.ts"
import type { UsedRepositories } from "./OlderSessions.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { namesPrivateModel } from "./PrivateModels.rules.ts"
import { lookAt, nextModelIsPrivate } from "./PrivateModels.task.ts"
import type { ListedPlace, PrivateNow, SameThread } from "./PrivateSigns.rules.ts"
import { leftOutStill, privateSignsOf, signsFromPrivate } from "./PrivateSigns.rules.ts"
import type { StarterCounts, WordsMatch } from "./ThreadLinks.rules.ts"
import type { SessionStart } from "./ThreadLinks.rules.ts"
import { asCompared, linkThreads, mayOpenWith } from "./ThreadLinks.rules.ts"
import type { PathOwners, ShownPiece } from "./ThreadSigns.rules.ts"
import {
  Shown,
  beginningOf,
  beginsCut,
  isPlaceGone,
  knownStanding,
  linesRan,
  makeShownIn,
  serverSigns,
  signsOf,
  textDoubts
} from "./ThreadSigns.rules.ts"
import { ThreadPart, grouped as groupedThreads } from "./Threads.rules.ts"
import { distinct } from "./WrittenPaths.rules.ts"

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

/** What a piece shows, in doubt where what came before the first line of its file is missing. */
const withCut = ({ shown, isCut }: { readonly shown: Shown; readonly isCut: boolean }): Shown =>
  Struct.assign(shown, { doubts: A.dedupe([...shown.doubts, ...(isCut ? [Doubt.Enum.HalfMissing] : [])]) })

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

/** The file as the machine described it before it was read, or nothing where it did not. */
const fileSeen = ({
  projects,
  file,
  info,
  got = O.none()
}: Pick<SessionFile, "projects" | "file"> & {
  readonly info: O.Option<FileSystem.File.Info>
  readonly got?: O.Option<FileRead>
}): O.Option<FileSeen> =>
  O.map(info, ({ size, mtime }) => ({
    ...R.getSomes({ proof: O.flatMap(got, ({ proof }) => proof) }),
    projects,
    file,
    size: Number(ByteSize.toBigInt(size)),
    changedAt: O.match(mtime, { onNone: () => 0, onSome: (at) => at.getTime() })
  }))

/** A file of a session that is no transcript, as it was before any was read. */
interface BesideFile {
  readonly session: string
  /** The project folder's name, which is the same in every place that holds a copy. */
  readonly project: string
  /** Nothing where the machine did not describe it. */
  readonly seen: O.Option<FileSeen>
}

/** The folder that a session's own transcripts begin in, then all the others by how many lines ran there. */
const foldersInOrder = (ran: { readonly began: Shown["ran"]; readonly all: Shown["ran"] }): ReadonlyArray<string> =>
  A.dedupe(
    A.map(
      [...A.take(ran.began, 1), ...A.sortWith(ran.all, ({ lines }) => lines, Order.flip(Num.Order))],
      ({ folder }) => folder
    )
  )

/** The files of a session that stand in the folder with its name. */
const childrenAmong = <File extends SessionFile>(files: ReadonlyArray<File>): ReadonlyArray<File> =>
  A.filter(files, ({ isMain, isLoneChild }) => !isMain && !isLoneChild)

/** The name of the project folder that a file stands in. */
const projectOf = ({ projects, file }: Pick<SessionFile, "projects" | "file">): string =>
  Str.replace(/\/.*$/, "")(Str.slice(projects.length + 1)(file))

/**
 * Whether a session has files in a project folder where its own transcript does not stand. Another session's could have
 * stood there, so nobody knows whose they are. Which place holds the transcript makes no difference, since one was
 * copied from another.
 */
const isApart = (at: {
  readonly mains: ReadonlyArray<SessionFile>
  readonly projects: ReadonlyArray<string>
}): boolean => {
  const own = HashSet.fromIterable(A.map(at.mains, projectOf))
  return A.isReadonlyArrayNonEmpty(at.mains) && A.some(at.projects, (project) => !HashSet.has(own, project))
}

/** The files of a session by what they are copies of. */
const byCopy = <File extends SessionFile>(files: ReadonlyArray<File>): ReadonlyArray<A.NonEmptyReadonlyArray<File>> =>
  R.values(A.groupBy(files, ({ copyOf }) => copyOf))

/** The transcripts of a session, each once, with the sizes of its copies. */
const filesOf = (own: ReadonlyArray<SessionFile & Parameters<typeof sizeOf>[0]>): ReadonlyArray<LearntFile> =>
  A.map(byCopy(own), (copies) => LearntFile.ofSizes({ name: copies[0].copyOf, sizes: A.map(copies, sizeOf) }))

/** What stands of a session on this machine now. */
const sessionNow = ({
  session,
  own
}: {
  readonly session: string
  readonly own: ReadonlyArray<SessionFile & Parameters<typeof sizeOf>[0] & { readonly got: O.Option<FileRead> }>
}): SessionNow => {
  const shown = Shown.sum(A.map(own, shownOf))
  const firstLine = O.flatMap(({ beginning }: FileRead) => O.flatMap(beginning, ({ line }) => line))
  const firstLines = A.getSomes(A.map(own, ({ got }) => firstLine(got)))
  return {
    session,
    files: filesOf(own),
    isRead: A.every(own, ({ got }) => O.isSome(got)),
    shown,
    read: R.values(
      R.map(
        A.groupBy(
          A.map(own, (one) => ({ name: one.copyOf, ran: shownOf(one).ran })),
          ({ name, ran }) =>
            `${name} ${A.join(
              A.map(ran, ({ folder, lines }) => `${lines} ${folder}`),
              " "
            )}`
        ),
        ([one]) => one
      )
    ),
    ties: A.dedupe([...shown.sameThreadAs, ...shown.goesOnIn, ...shown.startedBy, ...shown.compactions, ...firstLines])
  }
}

/** What is said of a path that nobody asked about. */
const unasked: PathOwners = {
  owners: [],
  unread: [],
  gone: O.none(),
  repositories: [],
  isPlain: false,
  isInStanding: false,
  once: [],
  behind: [],
  ends: [],
  within: [],
  nameless: [],
  remotes: []
}

/** The folders among those looked up that are gone, as one session used them. */
const usesOfGone = ({
  found,
  ...use
}: Pick<GoneUse, "session" | "isRun"> & { readonly found: ReadonlyArray<PathOwners> }): ReadonlyArray<GoneUse> =>
  A.map(
    A.filterMap(
      found,
      Filter.fromPredicateOption(({ gone }) => gone)
    ),
    ({ around }) => ({ ...use, around })
  )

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

/** Whether a private model ran in a transcript. */
const isPrivateRun = ({ got }: { readonly got: O.Option<FileRead> }): boolean =>
  O.exists(got, ({ isPrivate }) => isPrivate)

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
 * says it goes on in. Those that an earlier run left out because of a transcript that is gone now are left out still.
 */
const leftOutAmong = (input: {
  readonly files: ReadonlyArray<SessionFile & { readonly got: O.Option<FileRead> }>
  /** What the transcripts of the private sessions lead to. */
  readonly told: ReadonlyArray<Pick<Looked, "marks" | "goesOnIn">>
  /** The sessions that an earlier run left out. */
  readonly leftOutBefore: ReadonlyArray<string>
}): { readonly withheld: HashSet.HashSet<string>; readonly sourceGone: HashSet.HashSet<string> } => {
  const { files, told, leftOutBefore } = input
  const [open, own] = A.partition(files, (one) => (isPrivateRun(one) ? Result.fail(one) : Result.succeed(one)))
  const begun = A.filterMap(
    A.filter(open, ({ isMain }) => isMain),
    Filter.fromPredicateOption((one) => O.map(compactionOf(one), (mark) => ({ mark, session: one.session })))
  )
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
      ...leftOutBefore,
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
}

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

/** Whether something came before a session, by its files or, now that one of them is gone, by an earlier run. */
const isSourceKnown = (input: {
  readonly sources: ReadonlyArray<string>
  readonly hasFirstHalf: boolean
  readonly isHalf: boolean
  readonly recalled: Recalled
}): boolean =>
  A.isReadonlyArrayNonEmpty(input.sources) ||
  input.hasFirstHalf ||
  ((input.isHalf || !input.recalled.isWhole) && A.isReadonlyArrayNonEmpty(input.recalled.sameThreadAs))

/**
 * Whether nothing was missing before a session when it was learnt. A half missing now means a file went since. That says
 * nothing of a transcript that begins at a compaction which no run has seen in the session.
 */
const wasWhole = ({
  recalled,
  halves
}: {
  readonly recalled: Recalled
  readonly halves: ReadonlyArray<{ readonly got: O.Option<FileRead> }>
}): boolean =>
  O.exists(
    recalled.learnt,
    ({ shown, ties }) =>
      !A.contains(shown.doubts, Doubt.Enum.HalfMissing) &&
      A.every(halves, (one) => O.exists(compactionOf(one), (mark) => A.contains(ties, mark)))
  )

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
  /** The other files of its sessions. */
  readonly beside: ReadonlyArray<BesideFile>
}

const unlisted = (at: { readonly folder: string; readonly why: string }): Listing => ({
  folder: at.folder,
  listed: Result.fail(at.why),
  beside: []
})

/**
 * The transcripts under a folder of projects: `<project>/<session>.jsonl` and all under `<project>/<session>/`. A link
 * in it that leads nowhere is one more folder that was not read, because listing the others says nothing about it.
 *
 * The other files under `<project>/<session>/` are described here too, before anything is read. One that is written
 * later stands beside words that nobody judged.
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
  if (O.isNone(entries)) return [unlisted({ folder: projects, why: "it could not be listed" })]
  const transcripts = A.filter(entries.value, Str.endsWith(".jsonl"))
  if (A.some(transcripts, (entry) => isMisplaced(partsOf(entry))))
    return [
      unlisted({ folder: projects, why: "it is not the folder right around the projects' own, so name that one" })
    ]
  const others = A.filter(entries.value, (entry) => !Str.endsWith(".jsonl")(entry))
  const described = yield* Effect.forEach(
    A.filter(others, (entry) => partsOf(entry).length > 2),
    (entry) =>
      Effect.map(fs.stat(path.join(projects, entry)).pipe(Effect.option), (info) => {
        const [project, session = ""] = partsOf(entry)
        const isFolder = O.exists(info, ({ type }) => !FileType.is.File(type))
        return {
          isFolder,
          one: { session, project, seen: fileSeen({ projects, file: path.join(projects, entry), info }) }
        }
      }),
    { concurrency: 16 }
  )
  const gone = yield* Effect.filter(
    // A project's folder, a session's and those right in one.
    A.filter(others, (entry) => partsOf(entry).length <= 3),
    (entry) =>
      fs.exists(path.join(projects, entry)).pipe(
        Effect.map((isThere) => !isThere),
        Effect.orElseSucceed(() => true)
      ),
    { concurrency: 16 }
  )
  return [
    {
      folder: projects,
      listed: Result.succeed(A.filterMap(transcripts, Filter.fromPredicateOption(sessionFileOf))),
      beside: A.map(
        A.filter(described, ({ isFolder }) => !isFolder),
        ({ one }) => one
      )
    },
    ...A.map(gone, (entry) => unlisted({ folder: path.join(projects, entry), why: "it leads nowhere" }))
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
 * A file of a session as it was before any of the session was read
 *
 * @category models
 */
export interface FileSeen {
  /** The folder of projects that it was found under. */
  readonly projects: string
  readonly file: string
  readonly size: number
  /** When it last changed, in milliseconds. */
  readonly changedAt: number
  /** All of a transcript that was read, by its hash, which stays as it is while the transcript is only added to. */
  readonly proof?: FileProof
}

/**
 * Where a session stands on this machine and which folders it ran in
 *
 * @category models
 */
export interface SessionSeen {
  readonly session: string
  /** Its transcripts that were read, and the other files that stood beside them before that. */
  readonly files: ReadonlyArray<FileSeen>
  /** Whether the machine did not describe one of its files, so that it cannot be told what changed since. */
  readonly isPartUnlisted: boolean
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
  /**
   * The sessions that go to no store, for one of the three reasons counted below. One whose source is gone is a part all
   * the same, because what it shows counts for its whole thread.
   */
  readonly heldBack: HashSet.HashSet<string>
  /** How many sessions were left out because a private model ran in them. */
  readonly withheld: number
  /** How many sessions are held back because one whose words they hold has no transcript here. */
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
  /**
   * The sessions of which nothing stands here any more. They are parts too, by what earlier runs learnt of them, so that
   * the rest of a thread keeps its owner.
   */
  readonly gone: HashSet.HashSet<string>
  /** The folders that are gone and that nothing is known of, by the session that used one. */
  readonly goneFolders: ReadonlyArray<GoneUse>
  /** The sessions that an earlier run found in nobody's folder, where that folder would be the person's own today. */
  readonly heldAsNobodys: ReadonlyArray<HeldAsNobodys>
  /** The sessions that used a folder an earlier list gave to another owner, where today's list gives it to no other. */
  readonly heldAsAnothers: ReadonlyArray<HeldAsAnothers>
  /** The repositories that each session on this machine ran in or opened files in. */
  readonly used: ReadonlyArray<UsedRepositories>
  /** All that is known now, for the next run. */
  readonly learnt: Learnt
}

/**
 * A folder that is gone and that nothing is known of, as one session used it
 *
 * @category models
 */
export interface GoneUse {
  readonly session: string
  /** The nearest folder that still stands around it. */
  readonly around: string
  /** Whether the session ran in it. Otherwise it only opened a file of it. */
  readonly isRun: boolean
}

/**
 * A session that used a folder while it was nobody's, where the folder would be the person's own today
 *
 * @category models
 */
export interface HeldAsNobodys {
  readonly session: string
  readonly folders: ReadonlyArray<string>
  /** Where it would have run if nothing but today's folders counted. */
  readonly ran: OwnerSigns["ran"]
}

/**
 * A session that used a folder of another owner, where today's list gives the folder to no other owner
 *
 * @category models
 */
export interface HeldAsAnothers extends Pick<HeldAsNobodys, "session" | "folders"> {}

/** What to count of what earlier runs found of one session. */
type JudgedOf = (session: string) => ReadonlyArray<LearntVerdict>

/** A session, with what earlier runs learnt of it. */
type KnownSession = { readonly session: string; readonly learnt: O.Option<LearntSession> }

/** What is told of the paths of a session, with what is known of it. */
type LookOf = (known: KnownSession) => (at: string) => PathOwners

/** Where the lines of a session ran, and where if no earlier run had found some of its folders nobody's. */
interface RanOnce {
  /** Those folders. */
  readonly folders: ReadonlyArray<string>
  readonly ran: OwnerSigns["ran"]
  readonly ranThen: OwnerSigns["ran"]
}

/** Where the lines of each session ran, each line of a thread counted in one session only. */
const ranOnce = Effect.fn("ClaudeThreads.ranOnce")(function* ({
  sessions,
  looksOf
}: {
  readonly sessions: ReadonlyArray<
    KnownSession & {
      readonly sameThreadAs: ReadonlyArray<string>
      readonly files: ReadonlyArray<FileRan>
      /** What copies of its files held that are gone. */
      readonly lost: LearntSession["read"]
    }
  >
  readonly looksOf: (known: KnownSession) => {
    readonly folders: ReadonlyArray<string>
    readonly now: (at: string) => PathOwners
    readonly then: (at: string) => PathOwners
  }
}): Effect.fn.Return<HashMap.HashMap<string, RanOnce>, never, FileSystem.FileSystem> {
  const threads = yield* Effect.forEach(
    groupedThreads(sessions),
    Effect.fnUntraced(function* (thread): Effect.fn.Return<
      ReadonlyArray<readonly [string, RanOnce]>,
      never,
      FileSystem.FileSystem
    > {
      const looks = A.map(thread, (one) => ({ session: one.session, ...looksOf(one) }))
      const ranBy = (counted: ReadonlyArray<CountedLines>) =>
        A.map(looks, ({ session, folders, now, then }) => {
          const own = A.filter(counted, (one) => one.session === session)
          return { session, folders, now: linesRan(now)(own), then: linesRan(then)(own) }
        })
      const isOne = (either: ReadonlyArray<{ readonly held: OwnerSigns; readonly free: OwnerSigns }>): boolean =>
        homeOf(A.map(either, ({ held }) => held)) === homeOf(A.map(either, ({ free }) => free))
      const counted = yield* countLines({
        files: A.flatMap(thread, ({ files }) => files),
        lost: A.flatMap(thread, ({ session, lost }) => A.map(lost, ({ ran }) => readingOf({ session, ran }))),
        isSettled: (some) => {
          const ran = ranBy(some)
          return isOne(A.map(ran, ({ now }) => now)) && isOne(A.map(ran, ({ then }) => then))
        }
      })
      return A.map(ranBy(counted), ({ session, folders, now, then }) => [
        session,
        { folders, ran: now.held.ran, ranThen: then.held.ran }
      ])
    }),
    { concurrency: 4 }
  )
  return HashMap.fromIterable(A.flatten(threads))
})

/** By which rule lines alone would place a thread. */
const homeOf = (signs: ReadonlyArray<OwnerSigns>): PlacementRule => Placement.decide([OwnerSigns.sum(signs)]).rule

/** The hash of a text, by which it is found again without being kept. */
const hashOf = Effect.fnUntraced(function* (words: string): Effect.fn.Return<Sha256, ViewStopped, Digest.Digest> {
  const digest = yield* Digest.Digest
  const hash = yield* digest
    .digestHex(Digest.sha256, new TextEncoder().encode(words))
    .pipe(
      Effect.mapError(({ message }) => ViewStopped.make({ reason: `The hash of a text could not be made: ${message}` }))
    )
  return Sha256.make(hash)
})

/** The transcripts of a session, each by the hash of its name. */
const hashedFiles = Effect.forEach(
  ({ name, sizes }: LearntFile) => Effect.map(hashOf(name), (hash) => LearntFile.make({ name: hash, sizes })),
  { concurrency: 16 }
)

/** A doubt on a place of a private session, by hashes alone. */
const placeInHashes = Effect.fnUntraced(function* ({
  place,
  lines,
  depth,
  doubt
}: DoubtedPlace): Effect.fn.Return<PrivatePlace, ViewStopped, Digest.Digest> {
  const mark = yield* hashOf(place)
  const listed = yield* Effect.forEach(lines, hashOf, { concurrency: 1 })
  return PrivatePlace.make({ mark, listed, depth, settled: [], doubt })
})

/** The person's lines on a place of a private session, by hashes alone. */
const listedInHashes = Effect.fnUntraced(function* ({
  place,
  depth: needed,
  lines
}: MyPlace): Effect.fn.Return<ListedPlace, ViewStopped, Digest.Digest> {
  const mark = yield* hashOf(place)
  const inHashes = yield* Effect.forEach(
    lines,
    ({ line, depth }) => Effect.map(hashOf(line), (hash) => ({ line: hash, depth })),
    { concurrency: 1 }
  )
  return { mark, depth: needed, lines: inHashes }
})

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
  /** What earlier runs learnt of folders and sessions that may be gone. */
  readonly learnt?: Learnt
}): Effect.fn.Return<
  ReadParts,
  ViewStopped,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const { home, models, readings = readAnew, learnt = Learnt.nothing } = input
  const fs = yield* FileSystem.FileSystem
  const { list, links } = yield* withRealFolders({ list: input.list, links: learnt.links })
  const isSameJudge = Eq.equals(learnt.judgedBy, readings.madeBy)
  const shownIn = yield* makeShownIn({ list, home })
  const listings = yield* Effect.forEach(input.projects, transcriptsIn, { concurrency: 1 }).pipe(Effect.map(A.flatten))
  const files = A.flatMap(listings, ({ listed }) => Result.getOrElse(listed, () => A.empty<SessionFile>()))
  const isPlaceUnread = A.some(listings, ({ listed }) => Result.isFailure(listed))

  const showFile = Effect.fn("ClaudeThreads.showFile")(function* ({
    file,
    isMain,
    isLoneChild
  }: SessionFile): Effect.fn.Return<FileRead, SourceUnreadable, FileSystem.FileSystem | Digest.Digest> {
    // Taken before the file is read, so a file that was replaced in between is told by it.
    const proof = yield* proofOf({ file })
    // The first message can stand in a later piece, after a long line. Once it is found, no other piece is looked at.
    const pieces = readPieces(file).pipe(
      Stream.mapAccum(
        () => ({ isSettled: !isMain, hasBegun: !isMain }),
        (
          { isSettled, hasBegun },
          lines
        ): readonly [
          { readonly isSettled: boolean; readonly hasBegun: boolean },
          ReadonlyArray<ShownPiece & Pick<FileRead, "beginning" | "isPrivate">>
        ] => {
          const piece = shownIn({ lines, isMain })
          if (namesPrivateModel({ lines, models })) {
            return [{ isSettled: true, hasBegun: true }, [{ ...piece, beginning: O.none(), isPrivate: true }]]
          }
          const beginning = isSettled ? O.none<Beginning>() : beginningOf(lines)
          const isCut = hasBegun ? O.none<boolean>() : beginsCut(lines)
          const shown = withCut({ shown: piece.shown, isCut: O.contains(isCut, true) })
          return [
            { isSettled: isSettled || O.isSome(beginning), hasBegun: hasBegun || O.isSome(isCut) },
            [{ ...piece, shown, beginning, isPrivate: false }]
          ]
        }
      ),
      Stream.takeUntil(({ isPrivate }) => isPrivate)
    )
    const read = yield* Stream.runCollect(pieces)
    const shown = Shown.ofPieces(read)
    if (A.some(read, ({ isPrivate }) => isPrivate)) {
      // What its earlier pieces showed goes too. Only the lines say whose a sub-agent's file beside its parent is.
      const sameThreadAs = isLoneChild ? shown.sameThreadAs : []
      return Struct.assign(unseen, { shown: Struct.assign(unseen.shown, { sameThreadAs }), isPrivate: true })
    }
    return FileRead.make({
      shown,
      beginning: A.findFirst(read, ({ beginning }) => beginning),
      isPrivate: false,
      proof: O.some(proof)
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
      ).pipe(Effect.map((found) => ({ ...one, ...found }))),
    { concurrency: 1 }
  )
  // What a private model wrote is private however little of its transcript can be read. Only where it leads is not known.
  const traced = yield* Effect.forEach(
    A.filter(looked, (one) => one.isMain && isPrivateRun(one)),
    ({ file, session }) =>
      readings.looked({ file, read: lookAt({ file, from: 0, session, models }) }).pipe(
        Effect.option,
        Effect.map((told) => ({ session, told }))
      ),
    { concurrency: 1 }
  )
  const untraced = HashSet.fromIterable(A.flatMap(traced, ({ session, told }) => (O.isNone(told) ? [session] : [])))
  const standing = yield* Effect.forEach(
    R.toEntries(A.groupBy(looked, ({ session }) => session)),
    Effect.fnUntraced(function* ([session, own]): Effect.fn.Return<
      Pick<PrivateNow, "session" | "mark" | "files" | "isRead">,
      ViewStopped,
      Digest.Digest
    > {
      return {
        session,
        mark: yield* hashOf(session),
        files: yield* hashedFiles(filesOf(own)),
        isRead: !HashSet.has(untraced, session) && A.every(own, ({ got }) => O.isSome(got))
      }
    }),
    { concurrency: 16 }
  )
  const { withheld, sourceGone } = leftOutAmong({
    files: looked,
    told: A.getSomes(A.map(traced, ({ told }) => told)),
    leftOutBefore: leftOutStill({ now: standing, learnt: learnt.privates })
  })
  // A private session is read whole for its sign alone. Nothing else that it shows is kept, in the readings neither.
  const showWhole = ({ file, isMain }: SessionFile) =>
    readPieces(file).pipe(
      Stream.map((lines) => shownIn({ lines, isMain })),
      Stream.runCollect,
      Effect.map(Shown.ofPieces),
      Effect.option
    )
  const aside = yield* Effect.forEach(
    A.filter(looked, ({ session }) => HashSet.has(withheld, session)),
    (one) =>
      HashSet.has(waiting, one.session) || isPrivateRun(one)
        ? Effect.map(showWhole(one), (shown) => ({ ...one, shown }))
        : Effect.succeed({ ...one, shown: O.map(one.got, ({ shown }) => shown) }),
    { concurrency: 1 }
  )
  const open = A.filter(looked, ({ session }) => !HashSet.has(withheld, session))
  const stillWaiting = HashSet.difference(waiting, HashSet.union(withheld, sourceGone))
  const read = A.filter(open, ({ session }) => !HashSet.has(waiting, session))
  const holders = holdersOf(read)
  const holding = (mark: string) =>
    holders.pipe(
      HashMap.get(mark),
      O.getOrElse(() => A.empty<Holder>())
    )
  // A source that names no model yet shows as little as one that holds no message.
  const silent = silentAmong(open)
  const beside = A.groupBy(
    A.flatMap(listings, (listing) => listing.beside),
    ({ session }) => session
  )
  const grouped = R.toEntries(A.groupBy(read, ({ session }) => session))
  const recall = recallAmong({
    isSameJudge,
    learnt: A.filter(learnt.sessions, ({ session }) => !HashSet.has(withheld, session)),
    now: A.map(grouped, ([session, own]) => sessionNow({ session, own }))
  })
  const found = A.map(grouped, ([session, own]) => {
    const all = Shown.sum(A.map(own, shownOf))
    const sources = A.filter(all.sameThreadAs, (source) => source !== session)
    // One that waits is no part yet, so what goes on in it is looked for by a later count.
    const goesOnIn = A.filter(all.goesOnIn, (later) => later !== session && !HashSet.has(waiting, later))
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
    const halves = A.filter(starts, isLaterHalf)
    const hasFirstHalf =
      isHalf && A.every(halves, (one) => O.exists(compactionOf(one), (mark) => A.some(holding(mark), isFirstHalf)))
    const recalled = recall.of(session)
    const others = O.getOrElse(R.get(beside, session), () => A.empty<BesideFile>())
    return {
      session,
      own,
      others,
      mains,
      all,
      recalled,
      belongsWith: A.dedupe([...sources, ...marked, ...recalled.sameThreadAs]),
      goesOnIn: A.dedupe([...goesOnIn, ...recalled.goesOnIn]),
      startedBy: A.filter(A.dedupe([...all.startedBy, ...recalled.startedBy]), (starter) => starter !== session),
      hasSource: isSourceKnown({ sources, hasFirstHalf, isHalf, recalled }),
      beginning: A.head(beginnings),
      beginnings: A.getSomes(A.map(beginnings, ({ line }) => line)),
      isUnordered: areUnordered(beginnings),
      isApart: isApart({
        mains,
        projects: [...A.map(childrenAmong(own), projectOf), ...A.map(others, ({ project }) => project)]
      }),
      // Where the thread went on says nothing about what came before, and neither does a source that holds nothing.
      isSourceMissing:
        needsSource &&
        !hasFirstHalf &&
        !wasWhole({ recalled, halves }) &&
        A.every(sources, (source) => HashSet.has(silent, source))
    }
  })

  // A copy keeps the identifier of the first line, also one whose lines name only itself.
  const startingWith = A.groupBy(
    A.flatMap([...found, ...learnt.sessions], ({ session, beginnings }) =>
      A.map(beginnings, (line) => ({ session, line }))
    ),
    ({ line }) => line
  )
  const sessions = A.map(found, (one) => {
    const alike = A.flatMap(one.beginnings, (line) => O.getOrElse(R.get(startingWith, line), () => []))
    const copies = A.filter(
      A.map(alike, ({ session }) => session),
      (session) => session !== one.session
    )
    return { ...one, belongsWith: A.dedupe([...one.belongsWith, ...copies]) }
  })
  // What a run found of the lines of a thread is true of each session that holds them, so a copy has it too.
  const threadsKnown = groupedThreads([
    ...A.map(sessions, ({ session, belongsWith, goesOnIn }) => ({
      session,
      // One whose transcript is gone is there only as it was before.
      sameThreadAs: A.flatMap([...belongsWith, ...goesOnIn], (one) => [one, `${one} before`]),
      judged: A.empty<LearntVerdict>()
    })),
    ...A.map(learnt.sessions, ({ session, shown, judged: before }) => ({
      session: `${session} before`,
      sameThreadAs: A.flatMap([session, ...shown.sameThreadAs, ...shown.goesOnIn], (one) => [one, `${one} before`]),
      judged: before
    }))
  ])
  const judgedInThread = HashMap.fromIterable(
    A.flatMap(threadsKnown, (thread) => {
      const all = LearntVerdict.grouped(A.flatMap(thread, (one) => LearntVerdict.each(one.judged)))
      return A.map(thread, ({ session }) => [session, all] as const)
    })
  )
  const judgedOf: JudgedOf = (session) =>
    HashMap.get(judgedInThread, session).pipe(
      O.orElse(() => HashMap.get(judgedInThread, `${session} before`)),
      O.getOrElse(() => [])
    )

  const known = { folders: learnt.folders, links }
  const folders = yield* makeFolderOwners({ list, home, learnt: known })
  const shownLost = A.map(
    A.filter(learnt.sessions, ({ session }) => recall.isLost(session)),
    shownBefore
  )
  const placesOf = ({ ran, opened, named }: Pick<Shown, "ran" | "opened" | "named">): ReadonlyArray<string> => [
    ...A.map(ran, ({ folder }) => folder),
    ...opened,
    ...named
  ]
  const pathsJudged = A.flatMap(learnt.sessions, (one) =>
    A.flatMap(one.judged, ({ paths, ends }) => [...paths, ...ends])
  )
  const askAll = ({ ownersOf, shown }: { readonly shown: ReadonlyArray<Shown> } & Pick<typeof folders, "ownersOf">) =>
    Effect.forEach(
      HashSet.fromIterable([...A.flatMap(shown, placesOf), ...pathsJudged]),
      (at) => Effect.map(ownersOf(at), (found) => [at, found] as const),
      { concurrency: 16 }
    )
  const lookAmong = (some: ReadonlyArray<readonly [string, PathOwners]>) => {
    const found = HashMap.fromIterable(some)
    return (at: string): PathOwners => HashMap.get(found, at).pipe(O.getOrElse(() => unasked))
  }
  const asked = yield* askAll({
    ownersOf: folders.ownersOf,
    shown: [...A.map(sessions, ({ all }) => all), ...shownLost]
  })
  const look = lookAmong(asked)
  const verdicts = makeHeldVerdicts({ list: input.list, resolved: list })
  /** What is told of the paths of one session, by today's folders and by what earlier runs found of them. */
  const heldBy =
    ({ judged, found }: { readonly judged: JudgedOf; readonly found: (at: string) => PathOwners }): LookOf =>
    (one) =>
      pipe(found, knownStanding(one.learnt), verdicts.hold(judged(one.session)))
  const lookFor = heldBy({ judged: judgedOf, found: look })
  const signsOfServers = serverSigns(list)
  const signsLearnt =
    (lookOf: LookOf) =>
    (one: LearntSession): OwnerSigns =>
      OwnerSigns.sum([
        signsOf(lookOf({ session: one.session, learnt: O.some(one) }))(shownBefore(one)),
        OwnerSigns.make(signsOfServers(one.shown.servers))
      ])

  // What was once learnt of a session that is private now, while it was not. It is dropped after this run.
  const asideBefore = A.filter(learnt.sessions, ({ session }) => HashSet.has(withheld, session))
  const asideShown = [...A.flatMap(aside, ({ shown }) => O.toArray(shown)), ...A.map(asideBefore, shownBefore)]
  // Their folders are looked up apart, because what is learnt of those is kept.
  const asideOwners = yield* makeFolderOwners({ list, home, learnt: known })
  const askedAside = yield* askAll({ ownersOf: asideOwners.ownersOf, shown: asideShown })
  const lookAside = lookAmong(askedAside)
  const lookAsideFor = heldBy({ judged: judgedOf, found: lookAside })
  const places = makePrivatePlaces({ list: input.list, resolved: list })
  const linksOf = ({ session, shown }: { readonly session: string; readonly shown: Shown }) =>
    A.map(
      [
        ...shown.sameThreadAs,
        ...shown.goesOnIn,
        ...A.map(A.flatMap(shown.compactions, holding), (holder) => holder.session)
      ],
      (other): SameThread => [session, other]
    )
  const marksAside = A.flatMap(aside, ({ session, shown }) =>
    A.flatMap(O.toArray(shown), ({ compactions }) => A.map(compactions, (mark) => ({ session, mark })))
  )
  const asideNow = yield* Effect.forEach(
    R.toEntries(A.groupBy(aside, ({ session }) => session)),
    Effect.fnUntraced(function* ([session, own]): Effect.fn.Return<PrivateNow, ViewStopped, Digest.Digest> {
      const isRead = A.every(own, ({ shown }) => O.isSome(shown))
      const shown = A.flatMap(own, (one) => O.toArray(one.shown))
      const before = A.filter(asideBefore, (one) => one.session === session)
      const wasShown = A.map(before, shownBefore)
      const ofServers = A.map(before, (one) => signsOfServers(one.shown.servers))
      const { clients } = OwnerSigns.sum([
        ...A.map(shown, signsOf(lookAside)),
        ...A.map(before, signsLearnt(lookAsideFor))
      ])
      const lookBefore = (one: LearntSession) => lookAsideFor({ session, learnt: O.some(one) })
      const doubted = [
        ...A.flatMap(shown, (one) => places.doubted({ shown: one, look: lookAside })),
        ...A.flatMap(before, (one) => places.doubted({ shown: shownBefore(one), look: lookBefore(one) }))
      ]
      return {
        session,
        mark: yield* hashOf(session),
        isLeftOut: true,
        hasRun: A.some(own, isPrivateRun),
        leavesOut: yield* Effect.forEach(
          distinct([
            ...A.flatMap([...shown, ...wasShown], ({ goesOnIn }) => goesOnIn),
            // What it is a copy of is ordinary, unless only its sub-agents' files are left.
            ...A.flatMap(own, (one) => (isPrivateRun(one) ? shownOf(one).sameThreadAs : []))
          ]),
          hashOf,
          { concurrency: 16 }
        ),
        files: yield* hashedFiles(filesOf(own)),
        filesBefore: yield* hashedFiles(A.flatMap(before, ({ files }) => files)),
        isRead,
        clients,
        doubts: A.dedupe([
          ...(isRead ? [] : [Doubt.Enum.PartUnread]),
          ...A.flatMap([...shown, ...wasShown], textDoubts),
          ...A.flatMap(ofServers, ({ doubts }) => doubts)
        ]),
        places: yield* Effect.forEach(doubted, placeInHashes, { concurrency: 16 }),
        listed: yield* Effect.forEach(places.listed({ shown: Shown.sum(shown), look: lookAside }), listedInHashes, {
          concurrency: 16
        })
      }
    }),
    { concurrency: 1 }
  )
  // One that is ordinary now shows its signs itself. What it showed before stays, and a line can still settle a place.
  const marksLearnt = HashSet.fromIterable(A.map(learnt.privates, ({ mark }) => mark))
  const isBack = ({ session, mark }: Pick<PrivateNow, "session" | "mark">) =>
    HashSet.has(marksLearnt, mark) && !HashSet.has(withheld, session) && !HashSet.has(waiting, session)
  const backNow = yield* Effect.forEach(
    A.filter(standing, isBack),
    Effect.fnUntraced(function* (one): Effect.fn.Return<PrivateNow, ViewStopped, Digest.Digest> {
      const shown = Shown.sum(A.flatMap(read, (file) => (file.session === one.session ? [shownOf(file)] : [])))
      return {
        ...one,
        isLeftOut: false,
        hasRun: false,
        leavesOut: [],
        filesBefore: [],
        clients: [],
        doubts: [],
        places: [],
        listed: yield* Effect.forEach(places.listed({ shown, look }), listedInHashes, { concurrency: 16 })
      }
    }),
    { concurrency: 1 }
  )
  const privates = privateSignsOf({
    isSameJudge,
    learnt: learnt.privates,
    now: [...asideNow, ...backNow],
    links: [
      ...A.flatMap(aside, ({ session, shown }) =>
        A.flatMap(O.toArray(shown), (one) => linksOf({ session, shown: one }))
      ),
      ...A.flatMap(asideBefore, linksOf),
      ...A.flatMap(R.values(A.groupBy(marksAside, ({ mark }) => mark)), ([first, ...others]) =>
        A.map(others, ({ session }): SameThread => [first.session, session])
      ),
      ...A.flatMap(read, (one) =>
        A.map(
          A.filter(shownOf(one).goesOnIn, (later) => HashSet.has(withheld, later)),
          (later): SameThread => [one.session, later]
        )
      )
    ]
  })
  const signsAside = signsFromPrivate({
    privates,
    mine: yield* Effect.forEach(places.mine, hashOf, { concurrency: 16 })
  })
  // A thread that opens with words which one of them gave a tool may have been started by it, also once it is gone.
  const given = yield* Effect.forEach(
    A.flatMap(aside, ({ shown }) => A.flatMap(O.toArray(shown), ({ told }) => told)),
    (told) => Effect.map(hashOf(asCompared(told.words)), (hash) => LearntWords.make({ hash, at: told.at })),
    { concurrency: 16 }
  )
  const words = A.fromIterable(HashSet.fromIterable([...learnt.words, ...given]))
  const timesAside = R.map(
    A.groupBy(words, ({ hash }) => hash),
    A.map(({ at }) => at)
  )
  /**
   * How the paths of a session are looked up, and how they would be if no earlier run had found some of its folders
   * nobody's.
   */
  const looksOf = ({ session, learnt: before }: KnownSession) => {
    const now = lookFor({ session, learnt: before })
    const { folders: held, others } = verdicts.asNobodys({
      judged: judgedOf(session),
      today: knownStanding(before)(look)
    })
    const then = heldBy({ judged: () => others, found: look })({ session, learnt: before })
    return { folders: held, now, then: A.isReadonlyArrayEmpty(held) ? now : then }
  }
  /** Where the lines of each session ran, each line of its thread counted in one of them. */
  const lines = yield* ranOnce({
    looksOf,
    sessions: [
      ...A.map(sessions, ({ session, own, belongsWith, goesOnIn, recalled }) => ({
        session,
        sameThreadAs: [...belongsWith, ...goesOnIn],
        learnt: recalled.learnt,
        files: A.map(own, (one) => ({ session, file: one.file, ran: shownOf(one).ran })),
        lost: recalled.isWhole
          ? []
          : A.flatMap(
              O.toArray(recalled.learnt),
              LearntSession.notHeld({ now: sessionNow({ session, own }).read, isReplaced: recalled.isReplaced })
            )
      })),
      ...A.map(recall.gone, (one) => ({
        session: one.session,
        sameThreadAs: [...one.shown.sameThreadAs, ...one.shown.goesOnIn],
        learnt: O.some(one),
        files: [],
        lost: one.read
      }))
    ]
  })
  /** The signs of a session's files, with where its counted lines ran. Several of the files can hold the same line. */
  const withLines = ({ session, signs }: { readonly session: string; readonly signs: ReadonlyArray<OwnerSigns> }) =>
    OwnerSigns.make(
      Struct.assign(OwnerSigns.sum([...signs, signsAside(session)]), {
        ran: HashMap.get(lines, session).pipe(
          O.match({ onNone: () => OwnerSigns.make({}).ran, onSome: ({ ran }) => ran })
        )
      })
    )

  /** Where a file was lost, what it showed counts beside what is left. */
  const signsOfSession = (one: (typeof sessions)[number]): OwnerSigns => {
    const { session, own, isSourceMissing, isApart, isUnordered, recalled } = one
    const doubts = A.getSomes([
      isSourceMissing || isApart ? O.some(Doubt.Enum.HalfMissing) : O.none(),
      isUnordered ? O.some(Doubt.Enum.StarterUnknown) : O.none(),
      isPlaceUnread ? O.some(Doubt.Enum.PartUnread) : O.none()
    ])
    const lost = recalled.isWhole ? [] : O.toArray(recalled.learnt)
    return withLines({
      session,
      signs: [
        ...A.map(own, (file) => signsOf(lookFor({ session, learnt: recalled.learnt }))(shownOf(file))),
        ...A.map(lost, signsLearnt(lookFor)),
        OwnerSigns.make({ doubts })
      ]
    })
  }

  const goneOnIn = HashSet.fromIterable([
    ...A.flatMap(sessions, ({ goesOnIn }) => goesOnIn),
    ...A.flatMap(recall.gone, ({ shown }) => shown.goesOnIn)
  ])
  const begun = yield* Effect.forEach(
    sessions,
    Effect.fnUntraced(function* (one): Effect.fn.Return<SessionStart, ViewStopped, Digest.Digest> {
      const { session, own, beginning, all, belongsWith, goesOnIn, startedBy, hasSource } = one
      const opening = O.flatMap(beginning, (first) => first.opening)
      const hashes = yield* Effect.forEach(A.flatMap(O.toArray(opening), mayOpenWith), hashOf, { concurrency: 1 })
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
        sameThreadAs: A.dedupe([...belongsWith, ...goesOnIn]),
        startedBy,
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
        opening,
        told: all.told,
        hasSource: hasSource || HashSet.has(goneOnIn, session),
        heardAside: A.flatMap(hashes, (hash) => O.getOrElse(R.get(timesAside, hash), () => []))
      }
    }),
    { concurrency: 16 }
  )
  const linked = linkThreads(begun)
  const matchedToday = HashMap.fromIterable(A.map(linked.matches, (one) => [one.session, one] as const))
  const followed = A.map(sessions, ({ session, recalled }) =>
    matchWith({
      session,
      learnt: O.flatMap(recalled.learnt, ({ matched }) => matched),
      now: HashMap.get(matchedToday, session),
      isLost: recall.isLost
    })
  )
  // A starter that is only remembered no longer holds the words, so the part is taken as it was before the search.
  const parts = A.map(A.zip(A.zip(begun, linked.parts), followed), ([[{ part }, now], follows]) =>
    follows.pipe(
      O.filter(({ isRecalled }) => isRecalled),
      O.match({
        onNone: () => now,
        onSome: ({ match }) => {
          const doubts = HashSet.has(linked.besideOthers, part.session) ? [Doubt.Enum.StarterUnknown] : []
          const signs = OwnerSigns.sum([part.signs, OwnerSigns.make({ doubts })])
          return ThreadPart.make(Struct.assign(part, { signs, startedBy: [match.starter] }))
        }
      })
    )
  )
  const partsGone = A.map(recall.gone, (one) =>
    ThreadPart.make({
      session: one.session,
      sameThreadAs: A.dedupe([...one.shown.sameThreadAs, ...one.shown.goesOnIn]),
      startedBy: A.dedupe([
        ...one.shown.startedBy,
        ...one.matched.pipe(
          O.map(({ starter }) => starter),
          O.toArray
        )
      ]),
      signs: withLines({ session: one.session, signs: [signsLearnt(lookFor)(one)] }),
      size: ByteSize.zero,
      changedAt: DateTime.makeUnsafe(0)
    })
  )
  const learntSessions = A.map(A.zip(A.zip(sessions, parts), followed), ([[one, { signs: placedBy }], follows]) =>
    learntNow({
      ...one,
      now: sessionNow(one),
      shown: A.map(byCopy(one.own), (copies) => Shown.ofCopies(A.map(copies, shownOf))),
      signs: placedBy,
      sameThreadAs: one.belongsWith,
      match: O.map(follows, ({ match }) => match),
      judged: judgedOf(one.session),
      look,
      verdicts
    })
  )
  // Its files are gone, and its folders can go after them.
  const learntGone = A.map(recall.gone, (one) =>
    LearntSession.make(
      Struct.assign(one, {
        judged: verdicts.after({
          before: one.judged,
          thread: judgedOf(one.session),
          shown: shownBefore(one),
          today: knownStanding(O.some(one))(look)
        })
      })
    )
  )

  const heldAsNobodys = A.flatMap([...sessions, ...recall.gone], ({ session }) =>
    lines.pipe(
      HashMap.get(session),
      O.toArray,
      A.flatMap(({ folders: held, ranThen }): ReadonlyArray<HeldAsNobodys> =>
        A.isReadonlyArrayEmpty(held) ? [] : [{ session, folders: held, ran: ranThen }]
      )
    )
  )
  const heldAsAnothers = A.flatMap([...sessions, ...recall.gone], ({ session }): ReadonlyArray<HeldAsAnothers> => {
    const places = verdicts.asAnothers({ judged: judgedOf(session), today: look })
    return A.isReadonlyArrayNonEmpty(places) ? [{ session, folders: places }] : []
  })

  const seen = yield* Effect.forEach(
    sessions,
    ({ session, own, others, mains, all }) => {
      const files = [...A.map(own, fileSeen), ...A.map(others, ({ seen: one }) => one)]
      return Effect.map(
        Effect.forEach(
          foldersInOrder({ began: Shown.sum(A.map(mains, shownOf)).ran, all: all.ran }),
          (folder) => Effect.map(folders.remotesOf(folder), (remotes) => ({ folder, remotes })),
          { concurrency: 1 }
        ),
        (ran): SessionSeen => ({ session, files: A.getSomes(files), isPartUnlisted: A.some(files, O.isNone), ran })
      )
    },
    { concurrency: 16 }
  )

  return {
    parts: [...parts, ...partsGone],
    sessions: seen,
    starters: linked.starters,
    matches: [
      ...A.map(A.getSomes(followed), ({ match }) => match),
      ...A.getSomes(
        A.map(recall.gone, ({ session, matched }) =>
          O.map(matched, ({ starter, others }): WordsMatch => ({ session, starter, others }))
        )
      )
    ],
    gone: HashSet.fromIterable(A.map(recall.gone, ({ session }) => session)),
    goneFolders: A.flatMap(sessions, ({ session, all, recalled }) => {
      const lookOf = lookFor({ session, learnt: recalled.learnt })
      return [
        ...usesOfGone({ session, isRun: true, found: A.map(all.ran, ({ folder }) => lookOf(folder)) }),
        ...usesOfGone({ session, isRun: false, found: A.filter(A.map(all.opened, lookOf), isPlaceGone) })
      ]
    }),
    heldAsNobodys,
    heldAsAnothers,
    used: A.map(sessions, ({ session, all }) => ({
      session,
      folders: distinct(
        A.flatMap([...A.map(all.ran, ({ folder }) => folder), ...all.opened], (at: string) => {
          const { isInStanding, within } = look(at)
          return isInStanding ? within : []
        })
      )
    })),
    learnt: Learnt.make({
      ...(yield* folders.learnt),
      privates,
      words,
      judgedBy: readings.madeBy,
      sessions: [...learntSessions, ...learntGone]
    }),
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
    heldBack: withheld.pipe(HashSet.union(sourceGone), HashSet.union(waiting)),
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
