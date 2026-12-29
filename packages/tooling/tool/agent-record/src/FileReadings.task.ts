/**
 * What earlier runs read of each transcript, kept in a private folder of this machine. The transcripts hold tens of
 * gigabytes and few of them change within an hour.
 *
 * **Details**
 *
 * The one thing not to break: what is given out was read of the file as it is now. So its size and its time of change
 * are asked before it is read, and a reading with others is not used.
 *
 * @see {@link FileReading} for what is kept of one file
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { FileRead, Looked } from "./FileReadings.schema.ts"
import { FileReading, ReadingShelf } from "./FileReadings.schema.ts"
import { withRealFolders } from "./FolderOwners.task.ts"
import type { LearntLink } from "./Learnt.schema.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import { PrivateModelList } from "./PrivateModelList.schema.ts"
import { packSegment, unpackChecked } from "./SegmentBytes.rules.ts"

/** Gives what was read of a file before, or reads it. */
type Recall<Read, Needs = never> = (at: {
  readonly file: string
  readonly read: Effect.Effect<Read, SourceUnreadable, FileSystem.FileSystem | Needs>
}) => Effect.Effect<Read, SourceUnreadable, FileSystem.FileSystem | Needs>

/**
 * The three readings of a transcript, each taken from an earlier run where the file did not change since
 *
 * @see {@link readAnew} for a run that keeps nothing
 * @category models
 */
export interface FileReadings {
  /** Whether the first model that it names is a private one. */
  readonly model: Recall<O.Option<boolean>>
  /** What it shows of whether its session may be kept. */
  readonly looked: Recall<Looked>
  /** What it shows of whose thread it is. */
  readonly read: Recall<FileRead, Digest.Digest>
  /** What the readings were made by, or nothing where none are kept. */
  readonly madeBy: O.Option<string>
}

/**
 * The readings of a run that keeps nothing: every file is read.
 *
 * @category constructors
 */
export const readAnew: FileReadings = {
  model: ({ read }) => read,
  looked: ({ read }) => read,
  read: ({ read }) => read,
  madeBy: O.none()
}

/**
 * The readings of a run, and how it keeps them for the next one
 *
 * @category models
 */
export interface KeptReadings {
  readonly readings: FileReadings
  /** Write what is new, and drop what was read of files that this run did not ask for. */
  readonly save: Effect.Effect<void, PlatformError.PlatformError | S.SchemaError>
}

/** How many files the readings are spread over, so that a run writes again only the few that changed. */
const shelves = 256

/** How long a run reads on before it writes what it has so far, so that one that is cut short does not begin anew. */
const saveEveryMillis = 5 * 60 * 1000

/**
 * The readings that earlier runs kept in a folder.
 *
 * **Details**
 *
 * A file of readings that does not open, or that was made by other code or other settings, counts as none.
 *
 * @see {@link readBy} for what the readings were made by
 * @category constructors
 */
export const keepReadings = Effect.fn("agents.keepReadings")(function* (kept: {
  readonly folder: string
  readonly madeBy: string
}): Effect.fn.Return<KeptReadings, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { folder, madeBy } = kept
  const shelfOf = (file: string): number => Math.abs(Hash.string(file)) % shelves
  const nameOf = (shelf: number): string => `${shelf}.json.zst`
  const fileOf = (shelf: number): string => path.join(folder, nameOf(shelf))
  // Most shelves of a small machine have no file. Trying to open each of the 256 took half the time of a short run.
  const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => A.empty<string>()))
  const stored = HashSet.fromIterable(names)

  const before = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: Effect.fnUntraced(function* (shelf: number): Effect.fn.Return<HashMap.HashMap<string, FileReading>> {
      if (!pipe(stored, HashSet.has(nameOf(shelf)))) return HashMap.empty<string, FileReading>()
      const packed = yield* fs.readFile(fileOf(shelf)).pipe(Effect.option)
      return pipe(
        packed,
        O.flatMap(unpackChecked),
        O.flatMap((bytes) => ReadingShelf.FromJson.decodeOption(new TextDecoder().decode(bytes))),
        O.filter((one) => one.madeBy === madeBy),
        O.match({ onNone: () => A.empty<FileReading>(), onSome: ({ readings }) => readings }),
        A.map((one) => [one.file, one] as const),
        HashMap.fromIterable
      )
    })
  })
  const asked = MutableHashMap.empty<string, FileReading>()
  const changed = MutableHashSet.empty<number>()
  const unsaved = MutableHashSet.empty<number>()
  const nextSave = MutableRef.make((yield* Clock.currentTimeMillis) + saveEveryMillis)

  const write = ({ shelf, readings }: { readonly shelf: number; readonly readings: ReadonlyArray<FileReading> }) =>
    ReadingShelf.FromJson.encodeEffect(ReadingShelf.make({ madeBy, readings })).pipe(
      Effect.flatMap((text) =>
        savePrivateFile({ file: fileOf(shelf), text: packSegment(new TextEncoder().encode(text)) })
      ),
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.scoped
    )

  /**
   * Write what is new once enough time has passed. A reading of a file that was not asked for yet stays, and a shelf that
   * does not save now is written at the end.
   */
  const saveSoFar = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis
    if (now < MutableRef.get(nextSave)) return
    MutableRef.set(nextSave, Number.POSITIVE_INFINITY)
    const waiting = A.fromIterable(unsaved)
    MutableHashSet.clear(unsaved)
    const read = A.groupBy(asked.pipe(MutableHashMap.values, A.fromIterable), ({ file }) => `${shelfOf(file)}`)
    yield* Effect.forEach(
      waiting,
      Effect.fnUntraced(function* (shelf): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError> {
        const old = yield* Cache.get(before, shelf)
        const readings = O.getOrElse(O.fromUndefinedOr(read[`${shelf}`]), () => A.empty<FileReading>())
        const all = HashMap.union(old, HashMap.fromIterable(A.map(readings, (one) => [one.file, one] as const)))
        yield* write({ shelf, readings: all.pipe(HashMap.values, A.fromIterable) })
      }),
      { concurrency: 1, discard: true }
    )
  }).pipe(
    Effect.ignore({ log: "Warn", message: "What was read so far could not be saved. It is saved at the end." }),
    Effect.andThen(Clock.currentTimeMillis),
    Effect.map((now) => {
      if (MutableRef.get(nextSave) === Number.POSITIVE_INFINITY) MutableRef.set(nextSave, now + saveEveryMillis)
    })
  )

  /** What is known of a file as it is now, or nothing where the machine does not say when it changed. */
  const knownOf = Effect.fnUntraced(function* (file: string): Effect.fn.Return<O.Option<FileReading>> {
    const info = yield* fs.stat(file).pipe(Effect.option)
    const now = O.flatMap(info, ({ size, mtime }) =>
      O.map(mtime, (changedAt) =>
        FileReading.make({
          file,
          size,
          changedAt: changedAt.getTime(),
          model: O.none(),
          looked: O.none(),
          read: O.none()
        })
      )
    )
    if (O.isNone(now)) return O.none()
    const shelf = yield* Cache.get(before, shelfOf(file))
    return asked.pipe(
      MutableHashMap.get(file),
      O.orElse(() => HashMap.get(shelf, file)),
      O.filter(({ size, changedAt }) => size === now.value.size && changedAt === now.value.changedAt),
      O.orElse(() => now)
    )
  })

  const recall =
    <Read, Needs = never>({
      had,
      with: withRead
    }: {
      readonly had: (reading: FileReading) => O.Option<Read>
      readonly with: (read: O.Option<Read>) => Partial<Pick<FileReading, "model" | "looked" | "read">>
    }): Recall<Read, Needs> =>
    ({ file, read }) =>
      Effect.flatMap(knownOf(file), (known) => {
        if (O.isNone(known)) return read
        MutableHashMap.set(asked, file, known.value)
        return O.match(had(known.value), {
          onSome: Effect.succeed,
          onNone: () =>
            Effect.tap(read, (one) =>
              Effect.sync(() => {
                MutableHashSet.add(changed, shelfOf(file))
                MutableHashSet.add(unsaved, shelfOf(file))
                MutableHashMap.set(asked, file, Struct.assign(known.value, withRead(O.some(one))))
              }).pipe(Effect.andThen(saveSoFar))
            )
        })
      })

  const save = Effect.gen(function* () {
    const now = A.groupBy(asked.pipe(MutableHashMap.values, A.fromIterable), ({ file }) => `${shelfOf(file)}`)
    yield* Effect.forEach(
      A.makeBy(shelves, (shelf) => shelf),
      Effect.fnUntraced(function* (shelf): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError> {
        const readings = O.getOrElse(O.fromUndefinedOr(now[`${shelf}`]), () => A.empty<FileReading>())
        const old = yield* Cache.get(before, shelf)
        if (!MutableHashSet.has(changed, shelf) && HashMap.size(old) === readings.length) return
        yield* write({ shelf, readings })
      }),
      { concurrency: 1, discard: true }
    )
  })

  return {
    readings: {
      model: recall({ had: ({ model }) => model, with: (model) => ({ model }) }),
      looked: recall({ had: ({ looked }) => looked, with: (looked) => ({ looked }) }),
      read: recall({ had: ({ read }) => read, with: (read) => ({ read }) }),
      madeBy: O.some(madeBy)
    },
    save
  }
})

/** The packages that one needs, each with the version it asks for. */
const PackageNeeds = S.fromJsonString(
  S.Struct({ dependencies: S.optionalKey(S.Record(S.String, S.String)) }).annotate({
    description: "The packages that a package needs"
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/** The folder of a package and those of every package of the workspace that it needs, itself or through another. */
const workspaceFolders = Effect.fn("FileReadings.workspaceFolders")(function* (at: {
  /** The folder that the workspace's packages are linked in. */
  readonly linked: string
  readonly found: ReadonlyArray<string>
  readonly next: ReadonlyArray<string>
}): Effect.fn.Return<
  ReadonlyArray<string>,
  S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const { linked, next } = at
  if (A.isReadonlyArrayEmpty(next)) return at.found
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const needed = yield* Effect.forEach(
    next,
    Effect.fnUntraced(function* (folder): Effect.fn.Return<
      ReadonlyArray<string>,
      S.SchemaError | PlatformError.PlatformError
    > {
      const text = yield* fs.readFileString(path.join(folder, "package.json"))
      const { dependencies = {} } = yield* PackageNeeds.decodeEffect(text)
      const names = R.keys(R.filter(dependencies, Str.startsWith("workspace:")))
      return yield* Effect.forEach(names, (name) => fs.realPath(path.join(linked, name)), { concurrency: 8 })
    }),
    { concurrency: 8 }
  )
  const found = A.appendAll(at.found, next)
  const fresh = A.filter(A.dedupe(A.flatten(needed)), (folder) => !A.contains(found, folder))
  return yield* workspaceFolders({ linked, found, next: fresh })
})

/**
 * The hash of the code and the settings that a transcript is read by, or nothing while the code has changes that are not
 * committed.
 *
 * **Details**
 *
 * The code is the source of the package given and of the packages of the workspace that it needs. A commit to any other
 * package leaves the readings as they are, and so does another version of a package from elsewhere.
 *
 * @see {@link keepReadings} for what is kept under it
 * @category getters
 */
export const readBy = Effect.fn("agents.readBy")(function* (input: {
  /** The folder of the package that reads. */
  readonly code: string
  readonly home: string
  readonly list: OwnerList
  /** The links that earlier runs saw, because a listed folder can stand behind one. */
  readonly links: ReadonlyArray<LearntLink>
  readonly models: PrivateModelList
}): Effect.fn.Return<
  O.Option<string>,
  ViewStopped | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const digest = yield* Digest.Digest
  const path = yield* Path.Path
  const git = (args: ReadonlyArray<string>) => runOutcomeReader({ program: "git", cwd: input.code, args })
  const version = yield* Effect.gen(function* () {
    const top = yield* git(["rev-parse", "--show-toplevel"])
    const linked = path.join(top, "node_modules")
    const folders = yield* workspaceFolders({ linked, found: [], next: [input.code] })
    const sources = A.map(folders, (folder) => path.relative(top, path.join(folder, "src")))
    return yield* git(["rev-parse", ...A.map(sources, (source) => `HEAD:${source}`)]).pipe(
      Effect.zip(git(["status", "--porcelain", "--", ...A.map(sources, (source) => `:/${source}`)]))
    )
  }).pipe(Effect.option)
  const committed = O.filter(version, ([, changes]) => Str.isEmpty(Str.trim(changes)))
  if (O.isNone(committed)) return O.none()
  const list = yield* Effect.flatMap(withRealFolders(input), (real) => OwnerList.FromJson.encodeEffect(real.list))
  const models = yield* PrivateModelList.FromJson.encodeEffect(input.models)
  const all = A.join([committed.value[0], input.home, list, models], "\n")
  const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(all))
  return O.some(hash)
})
