/**
 * What this machine once learnt about whose its threads are, kept for when a folder or a transcript is gone.
 *
 * **Details**
 *
 * The one thing not to break: what a run remembers may add a client's sign or a doubt. It never makes a place the
 * person's own, and it never takes away a doubt from something that no run judged while it stood. What a run judged of a
 * session's path stays, whatever stands there later, while no newer line of the list of owners gives that place to the
 * person.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepositoryName, Sha256 } from "@beep/agent-record-model/Common"
import { ClientName, Owner } from "@beep/agent-record-model/Owner"
import { Doubt } from "@beep/agent-record-model/Placement"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Shown } from "./ThreadSigns.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * A repository that stood on this machine, with what told whose it is
 *
 * @see {@link LearntFolder.Encoded} for fields such as `folder` and `remotes`
 * @category models
 */
export class LearntFolder extends S.Opaque<LearntFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.NonEmptyString.pipe(S.annotateKey({ description: "Where it stood" })),
    remotes: S.Array(S.String).pipe(
      S.annotateKey({ description: "Every address its remotes ever had, the latest first" })
    ),
    keptBy: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description:
          "Every repository that ever kept its settings, the latest first, for a linked worktree or a submodule"
      })
    ),
    isUnread: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its remotes could not be read when it was last looked at" })
    ),
    wasNameless: S.Boolean.pipe(S.annotateKey({ description: "Whether it was ever seen without a remote" }))
  }).pipe(
    $I.annotate("LearntFolder", { description: "A repository that stood on this machine, with what told whose it is" })
  )
) {
  /**
   * What is known of one folder after it was looked at again. No address and no keeper is forgotten, nor that it had none.
   * Whether it could be read is as it was the last time, so that a damaged one that is deleted stays in doubt.
   */
  static readonly after =
    (before: O.Option<LearntFolder>) =>
    (now: LearntFolder): LearntFolder =>
      O.match(before, {
        onNone: () => now,
        onSome: ({ remotes, keptBy, wasNameless }) =>
          LearntFolder.make({
            folder: now.folder,
            isUnread: now.isUnread,
            wasNameless: now.wasNameless || wasNameless,
            remotes: A.dedupe(A.appendAll(now.remotes, remotes)),
            keptBy: A.dedupe(A.appendAll(now.keptBy, keptBy))
          })
      })
}

export declare namespace LearntFolder {
  /**
   * A folder with the addresses of its remotes.
   *
   * @see {@link LearntFolder} for the schema that checks fields such as `folder` and `remotes`
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly remotes: ReadonlyArray<string>
    readonly keptBy: ReadonlyArray<string>
    readonly isUnread: boolean
    readonly wasNameless: boolean
  }
}

/**
 * A link that led out of the repository it stood in
 *
 * @see {@link LearntLink.Encoded} for the `at` and `to` fields
 * @category models
 */
export class LearntLink extends S.Opaque<LearntLink, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.NonEmptyString.pipe(S.annotateKey({ description: "Where the link stood" })),
    to: S.NonEmptyString.pipe(S.annotateKey({ description: "Where it led" }))
  }).pipe($I.annotate("LearntLink", { description: "A link that led out of the repository it stood in" }))
) {}

export declare namespace LearntLink {
  /**
   * A link by its two paths.
   *
   * @see {@link LearntLink} for the schema that checks the `at` and `to` fields
   * @category models
   */
  export interface Encoded {
    readonly at: string
    readonly to: string
  }
}

/**
 * A doubt on one path of a session that a private model ran in, by hashes alone
 *
 * **Details**
 *
 * Neither the path nor a line of the list is kept. A person who knows which ones to try can find them again by their
 * hashes.
 *
 * @see {@link PrivatePlace.Encoded} for fields such as `mark` and `doubt`
 * @category models
 */
export class PrivatePlace extends S.Opaque<PrivatePlace, { readonly brand: unique symbol }>()(
  S.Struct({
    mark: Sha256.pipe(S.annotateKey({ description: "The hash of the place that the path led to" })),
    listed: S.Array(Sha256).pipe(
      S.annotateKey({ description: "The hashes of the lines that gave the place to the person then" })
    ),
    depth: S.Natural.pipe(S.annotateKey({ description: "How deep a line of the list has to go to settle the doubt" })),
    settled: S.Array(Sha256).pipe(
      S.annotateKey({ description: "The hashes of the lines that have settled the doubt, for as long as they stand" })
    ),
    doubt: Doubt
  }).pipe(
    $I.annotate("PrivatePlace", {
      description: "A doubt on one path of a session that a private model ran in, by hashes alone"
    })
  )
) {}

export declare namespace PrivatePlace {
  /**
   * The doubt as plain data.
   *
   * @see {@link PrivatePlace} for the schema that checks fields such as `mark` and `doubt`
   * @category models
   */
  export interface Encoded {
    readonly mark: string
    readonly listed: ReadonlyArray<string>
    readonly depth: number
    readonly settled: ReadonlyArray<string>
    readonly doubt: Doubt.Encoded
  }
}

/**
 * The starter that a session's first message led to, and the other threads that gave the same message before it
 *
 * @see {@link LearntStarter.Encoded} for the `starter` and `others` fields
 * @category models
 */
export class LearntStarter extends S.Opaque<LearntStarter, { readonly brand: unique symbol }>()(
  S.Struct({
    starter: S.NonEmptyString.pipe(S.annotateKey({ description: "The first session of the thread that is followed" })),
    others: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The other threads that gave the same message before it" })
    )
  }).pipe(
    $I.annotate("LearntStarter", {
      description:
        "The starter that a session's first message led to, and the other threads that gave the same message before it"
    })
  )
) {}

export declare namespace LearntStarter {
  /**
   * Sessions by their identifiers.
   *
   * @see {@link LearntStarter} for the schema that checks the `starter` and `others` fields
   * @category models
   */
  export interface Encoded {
    readonly starter: string
    readonly others: ReadonlyArray<string>
  }
}

/**
 * One transcript of a session by the name that its copies share, and how large each copy was
 *
 * @see {@link LearntFile.Encoded} for the `name` and `sizes` fields
 * @category models
 */
export class LearntFile extends S.Opaque<LearntFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "What every copy of it is called" })),
    sizes: S.Array(S.ByteSizeFromNumber).pipe(
      S.annotateKey({ description: "How many bytes each copy held, the largest first" })
    )
  }).pipe(
    $I.annotate("LearntFile", {
      description: "One transcript of a session by the name that its copies share, and how large each copy was"
    })
  )
) {
  /** The copies of one transcript, by their sizes in any order. */
  static readonly ofSizes = ({ name, sizes }: Pick<LearntFile, "name" | "sizes">): LearntFile =>
    LearntFile.make({ name, sizes: A.sort(sizes, Order.flip(ByteSize.Order)) })

  /** Whether there are as many copies as before and each is no smaller, so that none is missing. */
  static readonly holds =
    (before: LearntFile) =>
    ({ name, sizes }: LearntFile): boolean =>
      name === before.name &&
      sizes.length >= before.sizes.length &&
      A.every(A.zip(before.sizes, sizes), ([was, is]) => ByteSize.isGreaterThanOrEqualTo(is, was))

  /** The copies known by either, where the largest of the one is taken for the largest of the other, and so on. */
  static readonly most =
    (one: LearntFile) =>
    (other: LearntFile): LearntFile => {
      const shared = A.zipWith(one.sizes, other.sizes, ByteSize.max)
      const rest = A.map([one, other], ({ sizes }) => A.drop(sizes, shared.length))
      return LearntFile.make({ name: one.name, sizes: [...shared, ...A.flatten(rest)] })
    }

  /** Whether each copy of each transcript that was read before is still there and no smaller. */
  static readonly areHeld =
    (now: ReadonlyArray<LearntFile>) =>
    (before: ReadonlyArray<LearntFile>): boolean =>
      A.every(before, (one) => A.some(now, LearntFile.holds(one)))

  /** Every transcript that some name, each once with all its known copies. */
  static readonly known = (some: ReadonlyArray<LearntFile>): ReadonlyArray<LearntFile> =>
    A.map(R.values(A.groupBy(some, ({ name }) => name)), (same) =>
      A.reduce(A.tailNonEmpty(same), same[0], (known, one) => LearntFile.most(known)(one))
    )
}

export declare namespace LearntFile {
  /**
   * A transcript's name and the sizes of its copies in bytes.
   *
   * @see {@link LearntFile} for the schema that checks the `name` and `sizes` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly sizes: ReadonlyArray<number>
  }
}

/**
 * All that is kept of a session that a private model ran in: what it says about the thread it belongs to
 *
 * **Details**
 *
 * It holds no path, no word and no name of the session. Its mark and those of its places are hashes of them. Where an
 * ordinary session names it as its source or as what it goes on in, that session's own entry holds the name, as its
 * transcript does.
 *
 * @see {@link PrivateSign.Encoded} for fields such as `thread` and `clients`
 * @category models
 */
export class PrivateSign extends S.Opaque<PrivateSign, { readonly brand: unique symbol }>()(
  S.Struct({
    mark: Sha256.pipe(S.annotateKey({ description: "The hash of the session's identifier" })),
    files: S.Array(LearntFile).pipe(
      S.annotateKey({ description: "Its transcripts, each once and by the hash of its name" })
    ),
    hasRun: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether a private model ran in it, and not only in a session that it goes on from"
      })
    ),
    leavesOut: S.Array(Sha256).pipe(
      S.annotateKey({ description: "The sessions that hold what was said in it, by the hashes of their identifiers" })
    ),
    thread: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The ordinary sessions that it is one thread with" })
    ),
    clients: S.Array(ClientName).pipe(S.annotateKey({ description: "The clients that it showed" })),
    doubts: S.Array(Doubt).pipe(S.annotateKey({ description: "What its lines alone left uncertain" })),
    places: S.Array(PrivatePlace).pipe(S.annotateKey({ description: "What its paths left uncertain" }))
  }).pipe(
    $I.annotate("PrivateSign", {
      description:
        "All that is kept of a session that a private model ran in: what it says about the thread it belongs to"
    })
  )
) {}

export declare namespace PrivateSign {
  /**
   * The sign as plain data.
   *
   * @see {@link PrivateSign} for the schema that checks fields such as `thread` and `clients`
   * @category models
   */
  export interface Encoded {
    readonly mark: string
    readonly files: ReadonlyArray<LearntFile.Encoded>
    readonly hasRun: boolean
    readonly leavesOut: ReadonlyArray<string>
    readonly thread: ReadonlyArray<string>
    readonly clients: ReadonlyArray<ClientName.Encoded>
    readonly doubts: ReadonlyArray<Doubt.Encoded>
    readonly places: ReadonlyArray<PrivatePlace.Encoded>
  }
}

/**
 * What a run found of some paths of a session, and which lines of the list of owners held them then
 *
 * **Details**
 *
 * It keeps another owner, nobody, or a doubt. Folders change on their own, so a later look at the same path takes none
 * of it back. A line of the list does that gives the place to the person and that did not when this was found. It is kept
 * even then, because that line can be taken out again.
 *
 * @see {@link LearntVerdict.Encoded} for fields such as `paths` and `mine`
 * @category models
 */
export class LearntVerdict extends S.Opaque<LearntVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    paths: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The paths of the session that it is true of" })
    ),
    ends: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The other places that they led to" })),
    within: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The repositories that they stood in" })),
    nameless: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Those of the repositories that no remote is known of" })
    ),
    remotes: S.Array(S.String).pipe(S.annotateKey({ description: "The addresses of the remotes of those" })),
    mine: S.Array(S.String).pipe(
      S.annotateKey({ description: "The lines that gave one of the places to the person then" })
    ),
    others: S.Array(S.String).pipe(
      S.annotateKey({ description: "The folders listed for another owner then that held one of the places" })
    ),
    owners: S.Array(Owner).pipe(S.annotateKey({ description: "Whose they were, or nothing for nobody's" })),
    behind: S.Array(Owner).pipe(
      S.annotateKey({ description: "The clients whose signs there a line hid that called one of the places private" })
    ),
    unread: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The places that could not be read, so that an owner can be missing" })
    ),
    gone: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The nearest folder that still stood, where they were gone" })
    )
  }).pipe(
    $I.annotate("LearntVerdict", {
      description: "What a run found of some paths of a session, and which lines of the list of owners held them then"
    })
  )
) {
  /** Each path of some verdicts by itself. */
  static readonly each: (several: ReadonlyArray<LearntVerdict>) => ReadonlyArray<LearntVerdict> = A.flatMap(
    ({ paths, ...found }: LearntVerdict) => A.map(paths, (one) => LearntVerdict.make({ ...found, paths: [one] }))
  )

  /** The same verdicts, each once with all its paths. Two different ones of a path both stay. */
  static readonly grouped = (several: ReadonlyArray<LearntVerdict>): ReadonlyArray<LearntVerdict> => {
    const groups = MutableHashMap.empty<Omit<LearntVerdict, "paths">, HashSet.HashSet<string>>()
    A.forEach(several, ({ paths, ...found }) => {
      const met = groups.pipe(
        MutableHashMap.get(found),
        O.getOrElse(() => HashSet.empty<string>())
      )
      MutableHashMap.set(groups, found, HashSet.union(met, HashSet.fromIterable(paths)))
    })
    const all = pipe(
      A.fromIterable(groups),
      A.map(([found, paths]) => LearntVerdict.make({ ...found, paths: paths.pipe(A.fromIterable, A.sort(Str.Order)) }))
    )
    return A.sort(
      all,
      Order.mapInput(Str.Order, ({ paths }: LearntVerdict) => A.join(paths, "\n"))
    )
  }
}

export declare namespace LearntVerdict {
  /**
   * What was found of some paths, as plain data.
   *
   * @see {@link LearntVerdict} for the schema that checks fields such as `paths` and `mine`
   * @category models
   */
  export interface Encoded {
    readonly paths: ReadonlyArray<string>
    readonly ends: ReadonlyArray<string>
    readonly within: ReadonlyArray<string>
    readonly nameless: ReadonlyArray<string>
    readonly remotes: ReadonlyArray<string>
    readonly mine: ReadonlyArray<string>
    readonly others: ReadonlyArray<string>
    readonly owners: ReadonlyArray<Owner.Encoded>
    readonly behind: ReadonlyArray<Owner.Encoded>
    readonly unread: ReadonlyArray<string>
    readonly gone: string | null
  }
}

/**
 * What a session showed when its files were last read
 *
 * @see {@link LearntSession.Encoded} for fields such as `files` and `shown`
 * @category models
 */
export class LearntSession extends S.Opaque<LearntSession, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's identifier of the session" })),
    repository: S.OptionFromNullOr(RepositoryName).pipe(
      S.annotateKey({ description: "The repository it was first captured under" })
    ),
    files: S.Array(LearntFile).pipe(S.annotateKey({ description: "Its transcripts, each once" })),
    shown: Shown,
    read: S.Array(S.Struct({ name: S.String, ran: Shown.fields.ran })).pipe(
      S.annotateKey({ description: "How many lines ran in which folder by each copy of each transcript" })
    ),
    ties: S.Array(S.String).pipe(
      S.annotateKey({ description: "What its own lines tie it to others by: their sessions, marks and first lines" })
    ),
    openedIn: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The repositories with a remote that it opened a file of" })
    ),
    plain: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The paths of it that a run found nobody's while each of them stood" })
    ),
    stood: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The paths of it whose repository a run could read while it stood" })
    ),
    judged: S.Array(LearntVerdict).pipe(
      S.annotateKey({ description: "What a run found of its paths that no later look takes back" })
    ),
    beginnings: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The identifiers of the lines that its transcripts begin with" })
    ),
    matched: S.OptionFromNullOr(LearntStarter).pipe(
      S.annotateKey({ description: "The starter found by its first message, if one was" })
    )
  }).pipe($I.annotate("LearntSession", { description: "What a session showed when its files were last read" }))
) {
  /** Whether each copy of each transcript that was read before is still there and no smaller. */
  static readonly isWhole =
    (now: LearntSession["files"]) =>
    (self: LearntSession): boolean =>
      LearntFile.areHeld(now)(self.files)

  /**
   * What copies of its transcripts held that no copy with the same name holds as much of now.
   *
   * **Details**
   *
   * The harness only adds lines, so a copy with as many lines in every folder is the same one, or a newer one. Where
   * another file took the place of one, none of its lines are known to be held. They get a name of their own, so that no
   * later run takes them for lines of the new file.
   */
  static readonly notHeld =
    ({ now, isReplaced }: { readonly now: LearntSession["read"]; readonly isReplaced: boolean }) =>
    ({ read }: Pick<LearntSession, "read">): LearntSession["read"] => {
      if (isReplaced) return A.map(read, ({ name, ran }) => ({ name: `replaced ${name}`, ran }))
      const copies = A.groupBy(now, ({ name }) => name)
      return A.filter(read, ({ name, ran }) =>
        A.every(
          O.getOrElse(R.get(copies, name), () => []),
          (one) =>
            A.some(ran, ({ folder, lines }) => !A.some(one.ran, (is) => is.folder === folder && is.lines >= lines))
        )
      )
    }

  /**
   * What is known of a session that lost a transcript or a sign, by what is left of it.
   *
   * **Details**
   *
   * What is left holds the same lines as before, so of the lines in one folder the larger number counts. Where another
   * file stands in the place of one that showed a sign, the old one is remembered as a copy that is gone, so that the
   * sign stays however large the new one grows.
   */
  static readonly withLost =
    ({ before, isReplaced }: { readonly before: LearntSession; readonly isReplaced: boolean }) =>
    (now: LearntSession): LearntSession =>
      LearntSession.make({
        session: now.session,
        repository: O.firstSomeOf([before.repository, now.repository]),
        files: isReplaced
          ? A.map(R.toEntries(A.groupBy(A.appendAll(before.files, now.files), ({ name }) => name)), ([name, same]) =>
              LearntFile.ofSizes({ name, sizes: A.flatMap(same, ({ sizes }) => sizes) })
            )
          : LearntFile.known(A.appendAll(before.files, now.files)),
        shown: Shown.ofCopies([before.shown, now.shown]),
        read: [...LearntSession.notHeld({ now: now.read, isReplaced })(before), ...now.read],
        ties: A.dedupe(A.appendAll(before.ties, now.ties)),
        openedIn: A.dedupe(A.appendAll(before.openedIn, now.openedIn)),
        // Those of before that still count are among them.
        plain: now.plain,
        stood: now.stood,
        judged: now.judged,
        beginnings: A.dedupe(A.appendAll(before.beginnings, now.beginnings)),
        matched: O.firstSomeOf([now.matched, before.matched])
      })
}

export declare namespace LearntSession {
  /**
   * What one session showed, as plain data.
   *
   * @see {@link LearntSession} for the schema that checks fields such as `files` and `shown`
   * @category models
   */
  export interface Encoded {
    readonly session: string
    readonly repository: RepositoryName.Encoded | null
    readonly files: ReadonlyArray<LearntFile.Encoded>
    readonly shown: Shown.Encoded
    readonly read: ReadonlyArray<{ readonly name: string; readonly ran: Shown.Encoded["ran"] }>
    readonly ties: ReadonlyArray<string>
    readonly openedIn: ReadonlyArray<string>
    readonly plain: ReadonlyArray<string>
    readonly stood: ReadonlyArray<string>
    readonly judged: ReadonlyArray<LearntVerdict.Encoded>
    readonly beginnings: ReadonlyArray<string>
    readonly matched: LearntStarter.Encoded | null
  }
}

/**
 * That a tool was given some words by a session that is left out, by their hash
 *
 * **Details**
 *
 * A thread that opens with the same words may have been started by it. The words are not kept, and neither is which
 * session it was.
 *
 * @see {@link LearntWords.Encoded} for the `hash` and `at` fields
 * @category models
 */
export class LearntWords extends S.Opaque<LearntWords, { readonly brand: unique symbol }>()(
  S.Struct({
    hash: Sha256.pipe(S.annotateKey({ description: "The hash of the words" })),
    at: S.OptionFromNullOr(S.DateTimeUtcFromString).pipe(S.annotateKey({ description: "When they were given" }))
  }).pipe(
    $I.annotate("LearntWords", {
      description: "That a tool was given some words by a session that is left out, by their hash"
    })
  )
) {}

export declare namespace LearntWords {
  /**
   * A hash with its time as a text.
   *
   * @see {@link LearntWords} for the schema that checks the `hash` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly hash: string
    readonly at: string | null
  }
}

/**
 * All that this machine once learnt about whose its threads are
 *
 * @see {@link Learnt.Encoded} for fields such as `folders` and `sessions`
 * @category models
 */
export class Learnt extends S.Opaque<Learnt, { readonly brand: unique symbol }>()(
  S.Struct({
    folders: S.Array(LearntFolder).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each repository that a thread ran in or opened a file of" })
    ),
    sessions: S.Array(LearntSession).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each session that was read" })
    ),
    links: S.Array(LearntLink).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "The links on the way to a file or a listed folder, those that led elsewhere" })
    ),
    privates: S.Array(PrivateSign).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each session of a private model that says something of its thread" })
    ),
    words: S.Array(LearntWords).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "The words that sessions which are left out gave a tool, by their hashes" })
    ),
    judgedBy: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "A hash of the list and the code that the sessions were read with" })
    )
  }).pipe($I.annotate("Learnt", { description: "All that this machine once learnt about whose its threads are" }))
) {
  /** What is known before the first run. */
  static readonly nothing: Learnt = Learnt.make({})

  /** The file's text. */
  static readonly FromJson = S.fromJsonString(Learnt).pipe(
    $I.annotate("LearntFromJson", { description: "The text of the file that keeps what was learnt" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /** The same in one order, so that two runs over the same threads write the same text. */
  static readonly inOrder = ({ folders, sessions, links, privates, words, judgedBy }: Learnt): Learnt =>
    Learnt.make({
      judgedBy,
      words: A.sort(
        words,
        Order.mapInput(
          Str.Order,
          ({ hash, at }: LearntWords) => `${hash} ${O.match(at, { onNone: () => "", onSome: DateTime.formatIso })}`
        )
      ),
      links: A.sort(
        links,
        Order.mapInput(Str.Order, ({ at, to }: LearntLink) => `${at}\n${to}`)
      ),
      privates: A.sort(
        privates,
        Order.mapInput(Str.Order, ({ mark }: PrivateSign) => mark)
      ),
      folders: A.sort(
        folders,
        Order.mapInput(Str.Order, ({ folder }: LearntFolder) => folder)
      ),
      sessions: A.sort(
        sessions,
        Order.mapInput(Str.Order, ({ session }: LearntSession) => session)
      )
    })
}

export declare namespace Learnt {
  /**
   * All of it as plain data.
   *
   * @see {@link Learnt} for the schema that checks fields such as `folders` and `sessions`
   * @category models
   */
  export interface Encoded {
    readonly folders: ReadonlyArray<LearntFolder.Encoded>
    readonly sessions: ReadonlyArray<LearntSession.Encoded>
    readonly links: ReadonlyArray<LearntLink.Encoded>
    readonly privates: ReadonlyArray<PrivateSign.Encoded>
    readonly words: ReadonlyArray<LearntWords.Encoded>
    readonly judgedBy: string | null
  }
}
