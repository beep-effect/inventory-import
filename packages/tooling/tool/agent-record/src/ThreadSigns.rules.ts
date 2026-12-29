/**
 * What the lines of a Claude Code session show about whose thread it is: the folders it ran in, the files its tools were
 * given, the servers it asked, a listed name that a person typed, and the sessions it comes from.
 *
 * **Details**
 *
 * The one thing not to break: a line that cannot be read is counted and makes the owner uncertain, never passed over.
 * What a tool answered shows nothing: a search through many folders names files nobody opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { ListedOwner } from "@beep/agent-record-model/Owner"
import { ClientName, Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"
import { UnknownValue } from "@beep/schema/Wire"

import type { Beginning } from "./ClaudeLine.schema.ts"
import { SignLine } from "./ClaudeLine.schema.ts"
import { readName } from "./ClaudeTranscript.schema.ts"
import type { CountedLines, NamedLine } from "./LinesOnce.rules.ts"
import { inOneFile } from "./LinesOnce.rules.ts"
import { distinct, makeWrittenPaths } from "./WrittenPaths.rules.ts"
import { $I } from "./internal/identity.ts"

const Lines = S.Natural.pipe(S.annotateKey({ description: "How many lines" }))

/** Each folder once, with its counts made into one. */
const inEachFolder = (input: {
  readonly several: ReadonlyArray<{ readonly ran: ReadonlyArray<{ readonly folder: string; readonly lines: number }> }>
  readonly count: (lines: ReadonlyArray<number>) => number
}): ReadonlyArray<{ readonly folder: string; readonly lines: number }> =>
  pipe(
    A.groupBy(
      A.flatMap(input.several, ({ ran }) => ran),
      ({ folder }) => folder
    ),
    R.toEntries,
    A.map(([folder, ran]) => ({ folder, lines: input.count(A.map(ran, ({ lines }) => lines)) }))
  )

/** A line that ran in a folder, as one file tells it. */
type RanLine = Pick<NamedLine, "folder" | "id" | "copyOf">

/**
 * What a piece of one file shows, with its lines that ran in a folder
 *
 * @see {@link Shown.ofPieces} for what the whole file shows
 * @category models
 */
export interface ShownPiece {
  readonly shown: Shown
  readonly lines: ReadonlyArray<RanLine>
}

/**
 * What files of one session show about whose thread it is
 *
 * **Details**
 *
 * Its folders are not looked up yet, because the repository in one is asked of git once for all sessions.
 *
 * @see {@link Shown.Encoded} for fields such as `ran` and `clients`
 * @category models
 */
export class Shown extends S.Opaque<Shown, { readonly brand: unique symbol }>()(
  S.Struct({
    ran: S.Array(S.Struct({ folder: S.String, lines: Lines })).pipe(
      S.annotateKey({ description: "The folders its lines ran in" })
    ),
    clients: S.Array(ClientName).pipe(
      S.annotateKey({ description: "The clients whose listed files or servers a tool was given" })
    ),
    opened: S.Array(S.String).pipe(
      S.annotateKey({ description: "The files and folders it was given, without those of shared tools" })
    ),
    named: S.Array(S.String).pipe(S.annotateKey({ description: "The files and folders that a person typed" })),
    servers: S.Array(S.String).pipe(S.annotateKey({ description: "The servers it asked" })),
    doubts: S.Array(Doubt).pipe(S.annotateKey({ description: "What makes its owner uncertain" })),
    sameThreadAs: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Sessions it is a copy or the continuation of" })
    ),
    goesOnIn: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions that the thread goes on in" })),
    startedBy: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions that started it" })),
    compactions: S.Array(S.String).pipe(
      S.annotateKey({ description: "The marks of its compactions, which every file with the same place holds" })
    ),
    told: S.Array(S.Struct({ words: S.String, at: S.OptionFromNullOr(S.DateTimeUtcFromString) })).pipe(
      S.annotateKey({ description: "The words it started other threads with, on one line, and when" })
    ),
    unread: Lines.pipe(S.annotateKey({ description: "Lines that could not be read" }))
  }).pipe($I.annotate("Shown", { description: "What files of one session show about whose thread it is" }))
) {
  /** What several files, or several pieces of one, show together. */
  static readonly sum = (several: ReadonlyArray<Shown>): Shown =>
    Shown.make({
      ran: inEachFolder({ several, count: Num.sumAll }),
      clients: A.dedupe(A.flatMap(several, ({ clients }) => clients)),
      opened: distinct(A.flatMap(several, ({ opened }) => opened)),
      named: distinct(A.flatMap(several, ({ named }) => named)),
      servers: A.dedupe(A.flatMap(several, ({ servers }) => servers)),
      doubts: A.dedupe(A.flatMap(several, ({ doubts }) => doubts)),
      sameThreadAs: A.dedupe(A.flatMap(several, ({ sameThreadAs }) => sameThreadAs)),
      goesOnIn: A.dedupe(A.flatMap(several, ({ goesOnIn }) => goesOnIn)),
      startedBy: A.dedupe(A.flatMap(several, ({ startedBy }) => startedBy)),
      compactions: distinct(A.flatMap(several, ({ compactions }) => compactions)),
      told: A.flatMap(several, ({ told }) => told),
      unread: Num.sumAll(A.map(several, ({ unread }) => unread))
    })

  /** What the pieces of one file show together. A line that stands in several of them counts once. */
  static readonly ofPieces = (pieces: ReadonlyArray<ShownPiece>): Shown =>
    Struct.assign(Shown.sum(A.map(pieces, ({ shown }) => shown)), {
      ran: inOneFile(A.flatMap(pieces, ({ lines }) => lines))
    })

  /** What several copies of one file show together. They hold the same lines, so the most in one folder count. */
  static readonly ofCopies = (several: ReadonlyArray<Shown>): Shown => {
    const { ran: _, unread: __, ...all } = Shown.sum(several)
    const most = (counts: ReadonlyArray<number>): number => A.reduce(counts, 0, Num.max)
    return Shown.make({
      ...all,
      ran: inEachFolder({ several, count: most }),
      unread: most(A.map(several, ({ unread }) => unread))
    })
  }

  /** Nothing but the doubt, for a file that could not be read. */
  static readonly unread: Shown = Shown.make({
    ran: [],
    clients: [],
    opened: [],
    named: [],
    servers: [],
    doubts: [Doubt.Enum.PartUnread],
    sameThreadAs: [],
    goesOnIn: [],
    startedBy: [],
    compactions: [],
    told: [],
    unread: 0
  })
}

export declare namespace Shown {
  /**
   * What files of one session show, as plain data.
   *
   * @see {@link Shown} for the schema that checks fields such as `ran` and `clients`
   * @category models
   */
  export interface Encoded {
    readonly ran: ReadonlyArray<{ readonly folder: string; readonly lines: number }>
    readonly clients: ReadonlyArray<ClientName.Encoded>
    readonly opened: ReadonlyArray<string>
    readonly named: ReadonlyArray<string>
    readonly servers: ReadonlyArray<string>
    readonly doubts: ReadonlyArray<Doubt.Encoded>
    readonly sameThreadAs: ReadonlyArray<string>
    readonly goesOnIn: ReadonlyArray<string>
    readonly startedBy: ReadonlyArray<string>
    readonly compactions: ReadonlyArray<string>
    readonly told: ReadonlyArray<{ readonly words: string; readonly at: string | null }>
    readonly unread: number
  }
}

/** A text as its words alone, in lower case with one space around each, so a name is found whole or not at all. */
const inWords = (words: string): string =>
  ` ${pipe(words, Str.toLowerCase, Str.replace(/[^\p{L}\p{N}]+/gu, " "), Str.trim)} `

/** A connector known by a number alone. It changes when the connector is added again, so no list can keep up with it. */
const numbered = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

/** The folder that the paths of a line start from. */
const folderOf = ({ cwd }: SignLine): string => O.getOrElse(cwd, () => "/")

const idsOf = (links: SignLine["sessions"]): ReadonlyArray<string> =>
  A.filterMap(
    links,
    Filter.fromPredicateOption(({ id }) => id)
  )

const clientOf: (owner: Owner) => O.Option<ClientName> = Owner.match({
  Mine: () => O.none(),
  Client: ({ name }) => O.some(name),
  Private: () => O.none()
})

/**
 * What the servers that a session asked say about its owner, by today's list: the clients whose they are, and a doubt
 * where one is shared or known by a number alone.
 *
 * @category combinators
 */
export const serverSigns = (
  list: OwnerList
): ((servers: ReadonlyArray<string>) => Pick<Shown, "clients" | "doubts">) => {
  const ofServer = OwnerList.ofServer(list)
  const isSharedServer = OwnerList.isSharedServer(list)
  return (servers) => ({
    clients: A.dedupe(A.filterMap(A.map(servers, ofServer), Filter.fromPredicateOption(O.flatMap(clientOf)))),
    doubts: A.some(servers, (server) => isSharedServer(server) || (numbered.test(server) && O.isNone(ofServer(server))))
      ? [Doubt.Enum.SharedServer]
      : []
  })
}

/** A question on a path that keeps each answer. The same few paths come up in every command, and the list is long. */
const remembered = <Answer>(ask: (at: string) => Answer): ((at: string) => Answer) => {
  const answers = MutableHashMap.empty<string, Answer>()
  return (at) =>
    MutableHashMap.get(answers, at).pipe(
      O.getOrElse(() => {
        const answer = ask(at)
        MutableHashMap.set(answers, at, answer)
        return answer
      })
    )
}

/** What each line of a file holds, or nothing where it is no JSON, and whether the last one was not written to its end. */
const valuesIn = (lines: string) => {
  const parsed = (line: string) => UnknownValue.FromJson.decodeUnknownOption(line)
  const all = Str.split(lines, "\n")
  // Half a line after the last newline can still be written to its end. It is no line that stays unread.
  const last = A.lastNonEmpty(all)
  const isCutOff = Str.isNonEmpty(Str.trim(last)) && O.isNone(parsed(last))
  const values = pipe(
    isCutOff ? A.initNonEmpty(all) : all,
    A.filter((line) => Str.isNonEmpty(Str.trim(line)) && !SignLine.repeats(line)),
    A.map(parsed)
  )
  return { values, isCutOff }
}

/** The lines that can show whose a thread is, each as it stands and as it was read, or nothing for an unread one. */
const judgedIn = (values: ReadonlyArray<O.Option<unknown>>) =>
  // A record of another kind shows nothing. One of a known kind that does not decode is unread, as broken JSON is.
  A.map(
    A.filter(values, (value) => O.isNone(value) || SignLine.isJudged(value.value)),
    O.flatMap((value) => O.map(SignLine.decodeUnknownOption(value), (line) => ({ value, line })))
  )

/** Those of the read lines that ran in a folder, with their names. */
const ranAmong = (read: ReadonlyArray<{ readonly value: unknown; readonly line: SignLine }>): ReadonlyArray<RanLine> =>
  A.filterMap(
    read,
    Filter.fromPredicateOption(({ value, line }) =>
      O.map(line.cwd, (folder) => {
        const name = readName(value)
        return {
          folder,
          id: O.flatMap(name, ({ uuid }) => uuid),
          copyOf: O.flatMap(name, ({ forkedFrom }) => O.flatMap(forkedFrom, ({ messageUuid }) => messageUuid))
        }
      })
    )
  )

/**
 * The lines that ran in a folder, as {@link Shown} counts them, with what tells each from every other.
 *
 * @see {@link readingsOf} for how the same line is found in several files
 * @category converting
 */
export const linesThatRan = (lines: string): ReadonlyArray<RanLine> =>
  ranAmong(A.getSomes(judgedIn(valuesIn(lines).values)))

/**
 * Make the reader of a session's lines for one list of owners.
 *
 * **Details**
 *
 * It takes whole lines of one file, and whether the file is the session's own transcript. Only there does a person type:
 * a sub-agent's file begins with what an agent asked of it.
 *
 * @see {@link signsOf} for what is made of its answer
 * @category constructors
 */
export const makeShownIn = Effect.fn("makeShownIn")(function* (input: {
  readonly list: OwnerList
  readonly home: string
}): Effect.fn.Return<(part: { readonly lines: string; readonly isMain: boolean }) => ShownPiece, never, Path.Path> {
  const path = yield* Path.Path
  const { list, home } = input
  const ofPath = remembered(OwnerList.ofPath(list))
  const names = A.map(
    A.flatMap(list.listed, (entry) => entry.names),
    inWords
  )
  const isNamed = (words: string): boolean => {
    const text = inWords(words)
    return A.some(names, (name) => Str.includes(name)(text))
  }
  const isOfClient = (at: string): boolean => ofPath(at).pipe(O.flatMap(clientOf), O.isSome)
  const isSharedTool = remembered(OwnerList.isSharedTool(list))
  const foldersOf = A.flatMap(({ folders }: ListedOwner) => folders)
  const written = makeWrittenPaths({
    path,
    home,
    folders: [...foldersOf(list.listed), ...list.sharedTools],
    clients: foldersOf(A.filter(list.listed, ({ owner }) => O.isSome(clientOf(owner)))),
    isListed: (at) => O.isSome(ofPath(at)) || isSharedTool(at),
    isClients: isOfClient
  })
  const signsOfServers = serverSigns(list)
  /** What a person typed in a line: whether it names a client for certain or perhaps, and the paths in it. */
  const typedIn = (line: SignLine) =>
    A.map(SignLine.typed(line), (words) => {
      const { paths, isUnclear } = written.inText({ text: words, from: folderOf(line) })
      return { paths, namesClient: isNamed(words) || isUnclear || A.some(paths, isOfClient) }
    })

  return ({ lines, isMain }) => {
    const { values, isCutOff } = valuesIn(lines)
    const judged = judgedIn(values)
    const whole = A.getSomes(judged)
    const read = A.map(whole, ({ line }) => line)
    const ran = ranAmong(whole)
    const given = A.flatMap(read, (line) =>
      A.map(SignLine.opening(line), (value) => written.inInput({ value, from: folderOf(line) }))
    )
    const paths = distinct(A.flatMap(given, (one) => one.paths))
    const typed = isMain ? A.flatMap(read, typedIn) : []
    const servers = A.dedupe(A.flatMap(read, SignLine.servers))
    const asked = signsOfServers(servers)
    const started = A.flatMap(read, SignLine.starters)
    const shown = Shown.make({
      ran: inOneFile(ran),
      clients: A.dedupe([
        ...A.filterMap(A.map(paths, ofPath), Filter.fromPredicateOption(O.flatMap(clientOf))),
        ...asked.clients
      ]),
      opened: A.filter(paths, (one) => !isSharedTool(one)),
      named: A.filter(distinct(A.flatMap(typed, ({ paths }) => paths)), (one) => !isSharedTool(one)),
      servers,
      doubts: A.getSomes([
        isCutOff ? O.some(Doubt.Enum.PartUnread) : O.none(),
        A.some(started, ({ id }) => O.isNone(id)) ? O.some(Doubt.Enum.StarterUnknown) : O.none(),
        A.some(read, SignLine.hidesSource) ? O.some(Doubt.Enum.HalfMissing) : O.none(),
        A.head(asked.doubts),
        A.some(given, ({ isUnclear }) => isUnclear) ? O.some(Doubt.Enum.FolderUnclear) : O.none(),
        A.some(typed, ({ namesClient }) => namesClient) ? O.some(Doubt.Enum.ClientNamed) : O.none()
      ]),
      sameThreadAs: A.dedupe(A.flatMap(read, SignLine.holds)),
      goesOnIn: A.dedupe(
        A.filterMap(
          read,
          Filter.fromPredicateOption(({ continuedInSessionId }) => continuedInSessionId)
        )
      ),
      startedBy: A.dedupe(idsOf(started)),
      // A sub-agent's file can be summarized too, and its marks say nothing about its parent's.
      compactions: A.filter(A.filterMap(read, Filter.fromPredicateOption(SignLine.compaction)), () => isMain),
      told: A.flatMap(read, SignLine.told),
      unread: judged.length - read.length
    })
    return { shown, lines: ran }
  }
})

/**
 * Read how a transcript begins, or nothing where these lines hold no message.
 *
 * **Details**
 *
 * One in which the harness's summary stands before any message is a later half. Without the file that holds the first
 * one, nobody knows whose files the thread opened. Any other begins with the words that started the thread. What the
 * harness or an agent wrote before them does not show how it began.
 *
 * @category getters
 */
export const beginningOf = (lines: string): O.Option<Beginning> =>
  A.findFirst(Str.split(lines, "\n"), (line) => O.flatMap(SignLine.spoken(line), SignLine.beginning))

/**
 * Whether some lines begin in the middle of a thread, where one of them says on which line it follows.
 *
 * **Details**
 *
 * The harness writes with each line the one before it, and with the first of a session none. A first line that names one
 * was copied without what came before.
 *
 * @category predicates
 */
export const beginsCut = (lines: string): O.Option<boolean> =>
  O.map(O.fromNullishOr(/"parentUuid":(null|")/.exec(lines)), ([, before]) => before !== "null")

/**
 * Whose a folder is, by the list and by the remotes of its repository, and the repositories that could not be read
 *
 * @category models
 */
export interface FolderOwners {
  readonly owners: ReadonlyArray<Owner>
  readonly unread: ReadonlyArray<string>
  /**
   * The person or what is private, where only what was learnt of a repository that is gone says so. Something else can
   * have stood there since, so it counts only for a session that a run judged while it stood.
   */
  readonly once: ReadonlyArray<Owner>
  /** The clients that another sign shows, such as a remote, where a line hides it because it calls the place private. */
  readonly behind: ReadonlyArray<Owner>
}

/**
 * Whose a path is, and where it stood when nothing tells whose it is any more
 *
 * @category models
 */
export interface PathOwners extends FolderOwners {
  readonly gone: O.Option<GoneFolder>
  /** The repositories with a remote that it stands in, or stood in. */
  readonly repositories: ReadonlyArray<string>
  /** The other places that it leads to, by the links of today and of earlier runs. */
  readonly ends: ReadonlyArray<string>
  /** Every repository that it stands in, or stood in. */
  readonly within: ReadonlyArray<string>
  /** Those of them that a run saw without a remote, though it had one at another time. */
  readonly nameless: ReadonlyArray<string>
  /** Every address that the remotes of those ever had. */
  readonly remotes: ReadonlyArray<string>
  /** Whether it is nobody's and in no repository, and the folder that tells so stands and can be looked into. */
  readonly isPlain: boolean
  /** Whether it stands in a repository, or in several, and each of them is still there. */
  readonly isInStanding: boolean
}

/**
 * What can be told of a path that one session used, where it was found to be nobody's while it stood.
 *
 * **Details**
 *
 * That it is gone since says nothing more of what the session did there. It says nothing for a path that a run had not
 * read of this session by then, because something else can have stood in its place later.
 *
 * @category converting
 */
export const knownPlain = (paths: ReadonlyArray<string>) => {
  const plain = HashSet.fromIterable(paths)
  return (look: (at: string) => PathOwners) =>
    (at: string): PathOwners => {
      const found = look(at)
      return HashSet.has(plain, at) ? { ...found, gone: O.none() } : found
    }
}

/**
 * What can be told of a path that one session used, where a run read its repository while it stood.
 *
 * **Details**
 *
 * What the repository was then still counts for this session once it is gone. For one that no run judged by then it says
 * nothing, because another clone can have stood in its place later.
 *
 * @category converting
 */
export const knownInStanding = (paths: ReadonlyArray<string>) => {
  const read = HashSet.fromIterable(paths)
  return (look: (at: string) => PathOwners) =>
    (at: string): PathOwners => {
      const found = look(at)
      return HashSet.has(read, at) && A.isReadonlyArrayNonEmpty(found.within)
        ? { ...found, owners: A.dedupe([...found.owners, ...found.once]), gone: O.none() }
        : found
    }
}

/**
 * What can be told of the paths of one session, with what earlier runs found of each while it stood.
 *
 * @see {@link knownPlain} for the paths that were nobody's
 * @see {@link knownInStanding} for the paths in a repository
 * @category converting
 */
export const knownStanding =
  (learnt: O.Option<{ readonly plain: ReadonlyArray<string>; readonly stood: ReadonlyArray<string> }>) =>
  (look: (at: string) => PathOwners): ((at: string) => PathOwners) =>
    O.match(learnt, {
      onNone: () => look,
      onSome: ({ plain, stood }) => pipe(look, knownInStanding(stood), knownPlain(plain))
    })

/**
 * The nearest folder that still stands around a path that is gone, and whether the path's own folder is gone too
 *
 * @category models
 */
export interface GoneFolder {
  readonly around: string
  readonly isFolderGone: boolean
}

/**
 * Whether a file that was opened leaves its owner in doubt because its place is gone. A tool is often given a file that
 * never was, so its folder must be gone too, and something of the way to it must stand.
 *
 * @category predicates
 */
export const isPlaceGone = ({ gone }: Pick<PathOwners, "gone">): boolean =>
  O.exists(gone, ({ around, isFolderGone }) => isFolderGone && around !== "/")

/** Lines that ran in a folder, by whose it is. A folder that is private by any sign is private. */
const ranIn = ({
  owners,
  lines
}: {
  readonly owners: ReadonlyArray<Owner>
  /** How many count, for each answer to whose it is. */
  readonly lines: Pick<OwnerSigns["ran"], "mine" | "listedPrivate" | "elsewhere">
}): OwnerSigns => {
  const { mine, listedPrivate, elsewhere } = lines
  const none = { mine: 0, listedPrivate: 0, elsewhere: 0 }
  if (A.some(owners, Owner.guards.Private)) return OwnerSigns.make({ ran: { ...none, listedPrivate } })
  if (A.some(owners, Owner.guards.Mine)) return OwnerSigns.make({ ran: { ...none, mine } })
  return OwnerSigns.make({ ran: A.isReadonlyArrayEmpty(owners) ? { ...none, elsewhere } : none })
}

/**
 * Where the counted lines of a session ran.
 *
 * **Details**
 *
 * `held` places the thread: a line that may be the same as another counts against the person alone. `free` lets it count
 * for the person alone, so where both lead to one answer, nobody needs to know which lines are the same.
 *
 * @see {@link countedOnce} for the count
 * @category converting
 */
export const linesRan =
  (look: (at: string) => PathOwners) =>
  (counted: ReadonlyArray<CountedLines>): { readonly held: OwnerSigns; readonly free: OwnerSigns } => {
    const found = A.map(counted, (one) => ({ ...one, owners: look(one.folder).owners, all: one.lines + one.maybe }))
    return {
      held: OwnerSigns.sum(
        A.map(found, ({ owners, lines, all }) =>
          ranIn({ owners, lines: { mine: lines, listedPrivate: all, elsewhere: all } })
        )
      ),
      free: OwnerSigns.sum(
        A.map(found, ({ owners, lines, all }) =>
          ranIn({ owners, lines: { mine: all, listedPrivate: all, elsewhere: lines } })
        )
      )
    }
  }

/** Whether a line that calls a place private hides a client's sign there, or around it. */
const isClientHidden = ({ behind }: Pick<PathOwners, "behind">): boolean => A.isReadonlyArrayNonEmpty(behind)

const isPrivatePlace = ({ owners }: Pick<PathOwners, "owners">): boolean => A.some(owners, Owner.guards.Private)

/**
 * Whether a file that was opened says anything of whose a session is: that it is a client's or private, or a doubt. That
 * it is the person's or nobody's says nothing.
 *
 * @category predicates
 */
export const isTelling = (found: PathOwners): boolean =>
  A.some(found.owners, (owner) => !Owner.guards.Mine(owner)) ||
  A.isReadonlyArrayNonEmpty(found.unread) ||
  isClientHidden(found) ||
  isPlaceGone(found)

/** The clients among the owners of some paths. */
const clientsAmong = (found: ReadonlyArray<FolderOwners>): ReadonlyArray<ClientName> =>
  A.filterMap(
    A.flatMap(found, ({ owners }) => owners),
    Filter.fromPredicateOption(clientOf)
  )

/**
 * The paths of a session that leave its owner uncertain, each with the doubt.
 *
 * **Details**
 *
 * A place that could not be read can hide an owner. One that is gone and that nothing is known of can have had one,
 * unless a person only typed it. A client's path that a person typed was opened by nobody. A line that calls a place
 * private does not say that it is no client's, so a file opened there leaves that open where another sign shows a client.
 * So does a folder that a session ran in and that is not private itself, such as the person's own clone inside it.
 *
 * @category getters
 */
export const placeDoubts =
  (look: (at: string) => PathOwners) =>
  ({
    ran,
    opened,
    named
  }: Pick<Shown, "ran" | "opened" | "named">): ReadonlyArray<{
    readonly at: string
    readonly doubt: Doubt
  }> => {
    const doubted =
      ({ doubt, isDoubted }: { readonly doubt: Doubt; readonly isDoubted: (found: PathOwners) => boolean }) =>
      (paths: ReadonlyArray<string>) =>
        A.flatMap(paths, (at) => (isDoubted(look(at)) ? [{ at, doubt }] : []))
    const folders = A.map(ran, ({ folder }) => folder)
    const { ClientNamed, ClientHidden, PartUnread, FolderGone } = Doubt.Enum
    const isNamedClients = (found: PathOwners) => A.isReadonlyArrayNonEmpty(clientsAmong([found]))
    const isUnread = ({ unread }: PathOwners) => A.isReadonlyArrayNonEmpty(unread)
    return [
      ...doubted({ doubt: ClientNamed, isDoubted: isNamedClients })(named),
      ...doubted({ doubt: ClientHidden, isDoubted: isClientHidden })(opened),
      ...doubted({ doubt: ClientHidden, isDoubted: (found) => isClientHidden(found) && !isPrivatePlace(found) })(
        folders
      ),
      ...doubted({ doubt: PartUnread, isDoubted: isUnread })([...folders, ...opened, ...named]),
      ...doubted({ doubt: FolderGone, isDoubted: ({ gone }) => O.isSome(gone) })(folders),
      ...doubted({ doubt: FolderGone, isDoubted: isPlaceGone })(opened)
    ]
  }

/**
 * What the lines of a session alone leave uncertain, wherever its paths lead.
 *
 * @category getters
 */
export const textDoubts = ({ doubts, unread }: Pick<Shown, "doubts" | "unread">): ReadonlyArray<Doubt> =>
  unread === 0 ? doubts : A.dedupe([...doubts, Doubt.Enum.PartUnread])

/**
 * What a session shows about its owner, once each folder it ran in and each file it was given is looked up.
 *
 * **Details**
 *
 * A folder can have several owners: the one it is listed for, and those of its repository's remotes. A client among them
 * is a sign of that client. A file it was given is a sign of a client or of what is private, never of the person. A path
 * that a person typed only makes the owner uncertain, because nobody opened it. A place that is gone and that nothing is
 * known of makes it uncertain too, unless a person only typed it. So does a client's sign that a private line hides,
 * unless the session ran in a private place that hides the same one: then it stays private.
 *
 * @see {@link OwnerSigns} for what a thread is placed by
 * @category converting
 */
export const signsOf =
  (look: (at: string) => PathOwners) =>
  (shown: Shown): OwnerSigns => {
    const ran = A.map(shown.ran, ({ folder, lines }) => ({ ...look(folder), lines }))
    const opened = A.map(shown.opened, look)
    const ranBehind = A.flatMap(ran, (one) => (isPrivatePlace(one) ? one.behind : []))
    const isSettled = ({ at, doubt }: { readonly at: string; readonly doubt: Doubt }): boolean =>
      doubt === Doubt.Enum.ClientHidden && A.every(look(at).behind, (client) => A.contains(ranBehind, client))
    const doubts = A.filter(placeDoubts(look)(shown), (one) => !isSettled(one))
    return OwnerSigns.sum([
      OwnerSigns.make({
        clients: A.dedupe([...shown.clients, ...clientsAmong([...ran, ...opened])]),
        doubts: A.dedupe([...textDoubts(shown), ...A.map(doubts, ({ doubt }) => doubt)]),
        hasOpenedPrivate: A.some(opened, isPrivatePlace)
      }),
      ...A.map(ran, ({ owners, lines }) =>
        ranIn({ owners, lines: { mine: lines, listedPrivate: lines, elsewhere: lines } })
      )
    ])
  }

/**
 * A remote's address as the list of owners writes it, `host/owner/name` in lower case.
 *
 * **Example** (Reading the two ways one repository is written)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { remoteName } from "./ThreadSigns.rules.ts"
 *
 * remoteName("git@git.example:Owner/Name.git") // => O.some("git.example/owner/name")
 * remoteName("https://git.example/owner/name") // => O.some("git.example/owner/name")
 * ```
 *
 * @category converting
 */
export const remoteName = (address: string): O.Option<string> =>
  pipe(
    O.fromNullishOr(/^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^:/]+)(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/*$/i.exec(address)),
    O.map(([, host, name]) => Str.toLowerCase(`${host}/${name}`))
  )
