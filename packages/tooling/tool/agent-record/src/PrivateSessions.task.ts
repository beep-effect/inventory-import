/**
 * Which sessions under Claude Code's projects folder are kept out because a private model ran in them, or because they
 * hold what was said in one where it did.
 *
 * **Details**
 *
 * A session can go on under a new id with an ordinary model, and then it begins with the words of the one before, or with
 * a summary of them. Its lines name that one, or it begins at a compaction whose mark the other transcript holds. A mark
 * is looked for in the same project folder alone.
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

import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { isPrivateAfter, lookAt, marksHeld } from "./PrivateModels.task.ts"
import { isBesideParent } from "./SessionFile.rules.ts"

const isTranscript = Str.endsWith(".jsonl")

/** The session that a project folder's entry is of: its transcript, or the folder of its other files. */
const sessionNamed = Str.replace(/\.jsonl$/, "")

/**
 * A session's transcript and the files in its folder, relative to the root, and whether the session is private, or
 * nothing where no line names a model yet. Only an ordinary one has files.
 *
 * @category models
 */
export interface JudgedSession {
  readonly held: ReadonlyArray<string>
  readonly isPrivate: O.Option<boolean>
}

/**
 * The judge of the sessions under one projects folder, for one run
 *
 * @category models
 */
export interface PrivateSessions {
  /** Whether a session may be kept, and what it holds. */
  readonly judge: (at: {
    readonly root: string
    readonly transcript: string
  }) => Effect.Effect<JudgedSession, SourceUnreadable>
  /** Whether a private model came to run in a session since it was judged, asked for a file in its folder. */
  readonly wentPrivate: (at: {
    readonly root: string
    readonly file: string
  }) => Effect.Effect<boolean, SourceUnreadable>
}

/**
 * Make the judge of the sessions under one projects folder.
 *
 * **Gotchas**
 *
 * It lists the folders once and remembers what it read of each transcript. Make a new one for each run.
 *
 * @category constructors
 */
export const makePrivateSessions = Effect.fn("makePrivateSessions")(function* (where: {
  readonly projects: string
  readonly models: PrivateModelList
}): Effect.fn.Return<PrivateSessions, never, FileSystem.FileSystem | Path.Path> {
  const { projects, models } = where
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const seenFiles = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (file: string) => {
      const [, name = ""] = Str.split(path.relative(projects, file), path.sep)
      return lookAt({ file, session: sessionNamed(name), models }).pipe(
        Effect.provideService(FileSystem.FileSystem, fs)
      )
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
  const everywhere = yield* entriesOf(projects).pipe(
    Effect.flatMap(
      Effect.forEach(
        (folder) => {
          const root = path.join(projects, folder)
          return Effect.map(entriesOf(root), (entries) => ({ root, entries }))
        },
        { concurrency: 16 }
      )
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

  /** The other sessions of a project folder that hold the mark which a transcript begins at. */
  const holdersOf = Effect.fn("PrivateSessions.holdersOf")(function* (begun: {
    readonly file: string
    readonly mark: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { file, mark } = begun
    const root = path.dirname(file)
    const around = yield* transcriptsIn(root)
    const holding = yield* Effect.filter(
      A.filter(around, (name) => name !== path.basename(file)),
      (name) => {
        const other = path.join(root, name)
        return lookedAt(other).pipe(
          Effect.flatMap(({ isPrivate, marks }) =>
            // A private transcript was not looked at to its end, so it is asked for this one mark.
            O.contains(isPrivate, true)
              ? marksHeld({ file: other, marks: [mark] }).pipe(
                  Effect.map(A.isReadonlyArrayNonEmpty),
                  Effect.provideService(FileSystem.FileSystem, fs)
                )
              : Effect.succeed(A.contains(marks, mark))
          )
        )
      },
      { concurrency: 1 }
    )
    return A.map(holding, sessionNamed)
  })

  /** Whether a private model ran in a session, and the sessions whose words it holds. */
  const standingOf = Effect.fn("PrivateSessions.standingOf")(function* (of: {
    readonly roots: ReadonlyArray<string>
    readonly session: string
  }): Effect.fn.Return<{ readonly isPrivate: boolean; readonly sources: ReadonlyArray<string> }, SourceUnreadable> {
    const files = yield* transcriptsOf(of)
    const seen = yield* Effect.forEach(
      files,
      (file) => lookedAt(file).pipe(Effect.map((shown) => ({ file, ...shown }))),
      { concurrency: 1 }
    )
    if (A.some(seen, ({ isPrivate }) => O.contains(isPrivate, true))) return { isPrivate: true, sources: [] }
    const holders = yield* Effect.forEach(
      A.filter(seen, ({ file }) => path.basename(file) === `${of.session}.jsonl`),
      ({ file, beginsAt }) =>
        O.match(beginsAt, {
          onNone: () => Effect.succeed(A.empty<string>()),
          onSome: (mark) => holdersOf({ file, mark })
        }),
      { concurrency: 1 }
    )
    return { isPrivate: false, sources: [...A.flatMap(seen, ({ holds }) => holds), ...A.flatten(holders)] }
  })

  /** Whether a private model ran in any of some sessions, or in one whose words they hold, however far back. */
  const isPrivateBehind = Effect.fn("PrivateSessions.isPrivateBehind")(function* (asked: {
    readonly roots: ReadonlyArray<string>
    readonly sessions: ReadonlyArray<string>
    readonly met: HashSet.HashSet<string>
  }): Effect.fn.Return<boolean, SourceUnreadable> {
    const { roots, sessions, met } = asked
    if (A.isReadonlyArrayEmpty(sessions)) return false
    const standings = yield* Effect.forEach(sessions, (session) => standingOf({ roots, session }), { concurrency: 1 })
    if (A.some(standings, ({ isPrivate }) => isPrivate)) return true
    const known = HashSet.union(met, HashSet.fromIterable(sessions))
    const further = A.filter(
      A.dedupe(A.flatMap(standings, ({ sources }) => sources)),
      (source) => !HashSet.has(known, source)
    )
    return yield* isPrivateBehind({ roots: [], sessions: further, met: known })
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
      if (yield* isPrivateBehind({ roots: [root], sessions: [session], met: HashSet.empty() }))
        return { held: [], isPrivate: O.some(true) }
      const { isPrivate } = yield* lookedAt(path.join(root, transcript))
      if (O.isNone(isPrivate)) return { held: [], isPrivate }
      const inner = yield* filesUnder({ root, session, isMeant: () => true })
      return { held: A.prepend(inner, transcript), isPrivate }
    })
    return yield* judged.pipe(Effect.mapError(toldOf({ root, session })))
  })

  const wentPrivate = Effect.fn("PrivateSessions.wentPrivate")(function* (at: {
    readonly root: string
    readonly file: string
  }): Effect.fn.Return<boolean, SourceUnreadable> {
    const { root, file } = at
    const session = sessionNamed(A.headNonEmpty(Str.split(file, path.sep)))
    const later = transcriptsOf({ roots: [root], session }).pipe(
      Effect.flatMap(
        Effect.findFirst((transcript) =>
          lookedAt(transcript).pipe(
            Effect.flatMap(({ isPrivate, end }) =>
              O.contains(isPrivate, true)
                ? Effect.succeed(true)
                : isPrivateAfter({ file: transcript, from: end, models }).pipe(
                    Effect.provideService(FileSystem.FileSystem, fs)
                  )
            )
          )
        )
      ),
      Effect.map(O.isSome)
    )
    return yield* later.pipe(Effect.mapError(toldOf({ root, session })))
  })

  return { judge, wentPrivate }
})
