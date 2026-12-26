/**
 * Which sessions under the folders of Claude Code's projects are kept out because a private model ran in them, or because they
 * hold what was said in one where it did.
 *
 * **Details**
 *
 * A session can go on under a new id with an ordinary model, and then it begins with the words of the one before, or with
 * a summary of them. Its lines name that one, the other transcript says that it goes on in it, or it begins at a
 * compaction whose mark the other transcript holds. The last two are looked for in the same project folder alone. The
 * others are found wherever they stand, a copy kept in another place among them.
 *
 * A transcript is cleared away after some weeks. Where a session says that it holds the words of one whose transcript is
 * not here, nobody can tell whether a private model ran in that one, so the session is held back. Each run looks again.
 *
 * The one thing not to break: where something that decides cannot be read, the session waits. What the reader then says
 * goes to the store, so it names nothing outside the session.
 *
 * @see {@link lookAt} for what one transcript shows
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Looked } from "./FileReadings.schema.ts"
import type { FileReadings } from "./FileReadings.task.ts"
import { readAnew } from "./FileReadings.task.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { lookAt } from "./PrivateModels.task.ts"
import { isBesideParent } from "./SessionFile.rules.ts"
import { $I } from "./internal/identity.ts"

const isTranscript = Str.endsWith(".jsonl")

/** The session that a project folder's entry is of: its transcript, or the folder of its other files. */
const sessionNamed = Str.replace(/\.jsonl$/, "")

/**
 * What is known of whether a session may be kept
 *
 * **Details**
 *
 * An ordinary one may. A private one may not: a private model ran in it, or in one whose words it holds. The other two
 * wait, and are looked at again by the next run. The source is gone where a session whose words it holds has no
 * transcript here or is not named, and the model is unknown where no line names one yet.
 *
 * @see {@link Standing.Encoded} for the accepted values
 * @category models
 */
export const Standing = LiteralKit(["Ordinary", "Private", "SourceGone", "ModelUnknown"]).pipe(
  $I.annotate("Standing", { description: "What is known of whether a session may be kept" })
)
export type Standing = typeof Standing.Type
export declare namespace Standing {
  /**
   * The encoded form accepted by the `Standing` schema.
   *
   * @see {@link Standing} for the schema that checks it
   * @category models
   */
  export type Encoded = Standing
}

/**
 * What a project folder has of a session, its transcript and the files in its folder, relative to that project folder, and
 * whether the session may be kept. Only an ordinary one has files.
 *
 * @category models
 */
export interface JudgedSession {
  readonly held: ReadonlyArray<string>
  readonly standing: Standing
}

/**
 * The judge of the sessions under some folders of projects, for one run
 *
 * @category models
 */
export interface PrivateSessions {
  /** Whether a session may be kept, and what the project folder has of it. */
  readonly judge: (at: {
    readonly root: string
    readonly transcript: string
  }) => Effect.Effect<JudgedSession, SourceUnreadable>
  /**
   * Whether what was read of a file may be given out. It may not where a private model came to run in the session since it
   * was judged. A file that is no conversation waits too, while no model has answered the session's last message.
   */
  readonly mayKeep: (at: {
    readonly root: string
    readonly file: string
    readonly isConversation: boolean
  }) => Effect.Effect<boolean, SourceUnreadable>
}

/**
 * Make the judge of the sessions under some folders of projects.
 *
 * **Gotchas**
 *
 * It lists the folders once and remembers what it read of each transcript. Make a new one for each run.
 *
 * @category constructors
 */
export const makePrivateSessions = Effect.fn("makePrivateSessions")(function* (where: {
  /** The folders of projects: Claude Code's own, and those that hold copies of others. */
  readonly projects: ReadonlyArray<string>
  readonly models: PrivateModelList
  /** What earlier runs read. Without it every transcript asked for is read. */
  readonly readings?: FileReadings
}): Effect.fn.Return<PrivateSessions, never, FileSystem.FileSystem | Path.Path> {
  const { projects, models, readings = readAnew } = where
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const seenFiles = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (file: string) => {
      const place = A.findFirst(projects, (projects) => Str.startsWith(path.join(projects, path.sep))(file))
      const [, name = ""] = Str.split(
        path.relative(
          O.getOrElse(place, () => ""),
          file
        ),
        path.sep
      )
      return readings
        .looked({ file, read: lookAt({ file, from: 0, session: sessionNamed(name), models }) })
        .pipe(Effect.provideService(FileSystem.FileSystem, fs))
    }
  })

  /** What a transcript shows, read once. */
  const lookedAt = (file: string) => Cache.get(seenFiles, file)

  /** Whether something is there. Only its absence says that it is not. */
  const typeOf = (at: string): Effect.Effect<O.Option<FileSystem.File.Type>, PlatformError.PlatformError> =>
    fs.stat(at).pipe(
      Effect.map(({ type }) => O.some(type)),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
    )
  const isFolder = (at: string) => Effect.map(typeOf(at), O.exists(FileType.is.Directory))

  /** What is right in a folder, or nothing where there is no such folder. */
  const entriesOf = (folder: string): Effect.Effect<ReadonlyArray<string>, SourceUnreadable> =>
    isFolder(folder).pipe(
      Effect.flatMap((isThere) => (isThere ? fs.readDirectory(folder) : Effect.succeed(A.empty<string>()))),
      Effect.mapError(SourceUnreadable.fromError(folder))
    )

  /** Every project folder with what is right in it, and the project folders that hold something of each session. */
  const everywhere = yield* Effect.forEach(
    projects,
    (place) =>
      Effect.map(
        entriesOf(place),
        A.map((folder) => path.join(place, folder))
      ),
    { concurrency: 1 }
  ).pipe(
    Effect.map(A.flatten),
    Effect.flatMap(
      Effect.forEach((root) => Effect.map(entriesOf(root), (entries) => ({ root, entries })), { concurrency: 16 })
    ),
    Effect.map((folders) => ({
      folders,
      places: A.groupBy(
        A.flatMap(folders, ({ root, entries }) =>
          A.map(A.dedupe(A.map(entries, sessionNamed)), (session) => ({ session, root }))
        ),
        ({ session }) => session
      )
    })),
    Effect.cached
  )

  /** The transcripts right in a project folder. */
  const transcriptsIn = (root: string) =>
    Effect.map(everywhere, ({ folders }) =>
      pipe(
        A.filter(folders, (folder) => folder.root === root),
        A.flatMap(({ entries }) => A.filter(entries, isTranscript))
      )
    )

  /** The files under a session's folder whose names are meant, relative to the root. */
  const filesUnder = Effect.fn("PrivateSessions.filesUnder")(function* (where: {
    readonly root: string
    readonly session: string
    readonly isMeant: (entry: string) => boolean
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { root, session, isMeant } = where
    const folder = path.join(root, session)
    const unreadable = SourceUnreadable.fromError(folder)
    if (!(yield* isFolder(folder).pipe(Effect.mapError(unreadable)))) return []
    const entries = yield* fs.readDirectory(folder, { recursive: true }).pipe(Effect.mapError(unreadable))
    const files = yield* Effect.filter(
      A.filter(entries, isMeant),
      (entry) => {
        const file = path.join(folder, entry)
        return fs.stat(file).pipe(
          Effect.mapBoth({
            onFailure: SourceUnreadable.fromError(file),
            onSuccess: (info) => FileType.is.File(info.type)
          })
        )
      },
      { concurrency: 1 }
    )
    return A.map(A.sort(files, Str.Order), (entry) => path.join(session, entry))
  })

  /**
   * Every transcript of a session in one project folder: its own, those in its folder, and those that an older version
   * wrote for its sub-agents beside it.
   */
  const transcriptsAt = Effect.fn("PrivateSessions.transcriptsAt")(function* (where: {
    readonly root: string
    readonly session: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { root, session } = where
    const own = path.join(root, `${session}.jsonl`)
    const isThere = yield* typeOf(own).pipe(
      Effect.mapBoth({ onFailure: SourceUnreadable.fromError(own), onSuccess: O.isSome })
    )
    const inner = yield* filesUnder({ ...where, isMeant: isTranscript })
    const around = yield* transcriptsIn(root)
    const beside = yield* Effect.filter(
      A.map(A.filter(around, isBesideParent), (name) => path.join(root, name)),
      (file) => lookedAt(file).pipe(Effect.map(({ holds }) => A.contains(holds, session))),
      { concurrency: 1 }
    )
    return A.dedupe([...(isThere ? [own] : []), ...A.map(inner, (file) => path.join(root, file)), ...beside])
  })

  /** The session's own transcripts among some: one, or the copies of it where the folder asked about has none. */
  const ownAmong = (of: {
    readonly root: string
    readonly session: string
    readonly transcripts: ReadonlyArray<string>
  }): ReadonlyArray<string> => {
    const name = `${of.session}.jsonl`
    const here = path.join(of.root, name)
    return A.contains(of.transcripts, here)
      ? [here]
      : A.filter(of.transcripts, (transcript) => path.basename(transcript) === name)
  }

  /** Every transcript of a session, in the project folder asked about and in all the others. */
  const transcriptsOf = Effect.fn("PrivateSessions.transcriptsOf")(function* (of: {
    readonly roots: ReadonlyArray<string>
    readonly session: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { places } = yield* everywhere
    const others = R.get(places, of.session).pipe(O.map(A.map(({ root }) => root)), O.getOrElse(A.empty<string>))
    const found = yield* Effect.forEach(
      A.dedupe([...of.roots, ...others]),
      (root) => transcriptsAt({ root, session: of.session }),
      { concurrency: 1 }
    )
    return A.flatten(found)
  })

  /** The other sessions of a project folder that a transcript goes on from: one says so, or holds the mark it begins at. */
  const cameBefore = Effect.fn("PrivateSessions.cameBefore")(function* (begun: {
    readonly shown: Pick<Looked, "beginsAt" | "isLaterHalf">
    readonly file: string
    readonly session: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { file, session } = begun
    const { beginsAt, isLaterHalf } = begun.shown
    const root = path.dirname(file)
    const around = yield* transcriptsIn(root)
    const before = yield* Effect.filter(
      A.filter(around, (name) => name !== path.basename(file)),
      (name) =>
        lookedAt(path.join(root, name)).pipe(
          Effect.map(
            ({ goesOnIn, marks }) =>
              A.contains(goesOnIn, session) || O.exists(beginsAt, (mark) => A.contains(marks, mark))
          ),
          // One that cannot be read is reported for itself. It holds back only a session that begins with a summary.
          Effect.catchTag("SourceUnreadable", (error) => (isLaterHalf ? Effect.fail(error) : Effect.succeed(false)))
        ),
      { concurrency: 1 }
    )
    return A.map(before, sessionNamed)
  })

  /**
   * Whether a private model ran in a session, or its transcript is gone or hides whose words it holds, and the sessions
   * whose words it holds or that it goes on from.
   */
  const standingOf = Effect.fn("PrivateSessions.standingOf")(function* (of: {
    readonly roots: ReadonlyArray<string>
    readonly session: string
  }): Effect.fn.Return<{ readonly standing: Standing; readonly sources: ReadonlyArray<string> }, SourceUnreadable> {
    const files = yield* transcriptsOf(of)
    const seen = yield* Effect.forEach(files, (file) => lookedAt(file).pipe(Effect.map((shown) => ({ file, shown }))), {
      concurrency: 1
    })
    if (A.some(seen, ({ shown }) => O.contains(shown.isPrivate, true)))
      return { standing: Standing.Enum.Private, sources: [] }
    const own = A.filter(seen, ({ file }) => path.basename(file) === `${of.session}.jsonl`)
    const before = yield* Effect.forEach(own, ({ file, shown }) => cameBefore({ file, shown, session: of.session }), {
      concurrency: 1
    })
    // The files of its sub-agents alone do not show which model ran in it.
    const isGone = A.isReadonlyArrayEmpty(own) || A.some(seen, ({ shown }) => shown.hidesSource)
    return {
      standing: isGone ? Standing.Enum.SourceGone : Standing.Enum.Ordinary,
      sources: [...A.flatMap(seen, ({ shown }) => shown.holds), ...A.flatten(before)]
    }
  })

  /**
   * Whether a private model ran in any of some sessions, or in one whose words they hold, however far back. One that is
   * gone does not end the search, since a private one can stand beside it.
   */
  const standingBehind = Effect.fn("PrivateSessions.standingBehind")(function* (asked: {
    readonly roots: ReadonlyArray<string>
    readonly sessions: ReadonlyArray<string>
    readonly met: HashSet.HashSet<string>
    /** What was found of those that were met. */
    readonly found: Standing
  }): Effect.fn.Return<Standing, SourceUnreadable> {
    const { roots, sessions, met } = asked
    if (A.isReadonlyArrayEmpty(sessions)) return asked.found
    const standings = yield* Effect.forEach(sessions, (session) => standingOf({ roots, session }), { concurrency: 1 })
    const isSome = (one: Standing) => A.some(standings, ({ standing }) => standing === one)
    if (isSome(Standing.Enum.Private)) return Standing.Enum.Private
    const found = isSome(Standing.Enum.SourceGone) ? Standing.Enum.SourceGone : asked.found
    const known = HashSet.union(met, HashSet.fromIterable(sessions))
    const further = A.filter(
      A.dedupe(A.flatMap(standings, ({ sources }) => sources)),
      (source) => !HashSet.has(known, source)
    )
    return yield* standingBehind({ roots: [], sessions: further, met: known, found })
  })

  /** A failure as it may be told: one from outside the session says only that something else could not be read. */
  const toldOf =
    ({ root, session }: { readonly root: string; readonly session: string }) =>
    (error: SourceUnreadable): SourceUnreadable => {
      const own = path.join(root, `${session}.jsonl`)
      const isOwn = error.file === own || Str.startsWith(path.join(root, session, path.sep))(error.file)
      return isOwn
        ? error
        : SourceUnreadable.make({
            file: own,
            reason: "something outside it that shows whether it may be kept could not be read"
          })
    }

  const judge = Effect.fn("PrivateSessions.judge")(function* (at: {
    readonly root: string
    readonly transcript: string
  }): Effect.fn.Return<JudgedSession, SourceUnreadable> {
    const { root, transcript } = at
    const session = sessionNamed(transcript)
    const judged = Effect.gen(function* (): Effect.fn.Return<JudgedSession, SourceUnreadable> {
      const standing = yield* standingBehind({
        roots: [root],
        sessions: [session],
        met: HashSet.empty(),
        found: Standing.Enum.Ordinary
      })
      if (standing !== Standing.Enum.Ordinary) return { held: [], standing }
      const own = ownAmong({ root, session, transcripts: yield* transcriptsOf({ roots: [root], session }) })
      const shown = yield* Effect.forEach(own, lookedAt, { concurrency: 1 })
      if (A.every(shown, ({ isPrivate }) => O.isNone(isPrivate)))
        return { held: [], standing: Standing.Enum.ModelUnknown }
      const inner = yield* filesUnder({ root, session, isMeant: () => true })
      return { held: A.contains(own, path.join(root, transcript)) ? A.prepend(inner, transcript) : inner, standing }
    })
    return yield* judged.pipe(Effect.mapError(toldOf({ root, session })))
  })

  const mayKeep = Effect.fn("PrivateSessions.mayKeep")(function* (at: {
    readonly root: string
    readonly file: string
    readonly isConversation: boolean
  }): Effect.fn.Return<boolean, SourceUnreadable> {
    const { root, file, isConversation } = at
    const session = sessionNamed(A.headNonEmpty(Str.split(file, path.sep)))
    const holdsBack = Effect.fnUntraced(function* (of: {
      readonly transcript: string
      readonly isOwn: boolean
    }): Effect.fn.Return<boolean, SourceUnreadable> {
      const { transcript, isOwn } = of
      const before = yield* lookedAt(transcript)
      const later = yield* lookAt({ file: transcript, from: before.end, session, models }).pipe(
        Effect.provideService(FileSystem.FileSystem, fs)
      )
      if (A.some([before, later], ({ isPrivate }) => O.contains(isPrivate, true))) return true
      const isAnswered = O.orElse(later.isAnswered, () => before.isAnswered)
      return !isConversation && isOwn && O.contains(isAnswered, false)
    })
    return yield* transcriptsOf({ roots: [root], session }).pipe(
      Effect.map((transcripts) => {
        const own = ownAmong({ root, session, transcripts })
        return A.map(transcripts, (transcript) => ({ transcript, isOwn: A.contains(own, transcript) }))
      }),
      Effect.flatMap(Effect.findFirst(holdsBack)),
      Effect.mapBoth({ onFailure: toldOf({ root, session }), onSuccess: O.isNone })
    )
  })

  return { judge, mayKeep }
})
