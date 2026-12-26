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
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { OwnerList } from "@beep/agent-record-model/Owner"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { FileRead, Looked } from "./FileReadings.schema.ts"
import { FileReading, ReadingShelf } from "./FileReadings.schema.ts"
import { withRealFolders } from "./FolderOwners.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import { PrivateModelList } from "./PrivateModelList.schema.ts"
import { packSegment, unpackChecked } from "./SegmentBytes.rules.ts"

/** Gives what was read of a file before, or reads it. */
type Recall<Read> = (at: {
  readonly file: string
  readonly read: Effect.Effect<Read, SourceUnreadable, FileSystem.FileSystem>
}) => Effect.Effect<Read, SourceUnreadable, FileSystem.FileSystem>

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
  readonly read: Recall<FileRead>
}

/**
 * The readings of a run that keeps nothing: every file is read.
 *
 * @category constructors
 */
export const readAnew: FileReadings = {
  model: ({ read }) => read,
  looked: ({ read }) => read,
  read: ({ read }) => read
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
  const fileOf = (shelf: number): string => path.join(folder, `${shelf}.json.zst`)

  const before = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (shelf: number) =>
      fs.readFile(fileOf(shelf)).pipe(
        Effect.option,
        Effect.map((stored) =>
          pipe(
            stored,
            O.flatMap(unpackChecked),
            O.flatMap((bytes) => ReadingShelf.FromJson.decodeOption(new TextDecoder().decode(bytes))),
            O.filter((one) => one.madeBy === madeBy),
            O.match({ onNone: () => A.empty<FileReading>(), onSome: ({ readings }) => readings }),
            A.map((one) => [one.file, one] as const),
            HashMap.fromIterable
          )
        )
      )
  })
  const asked = MutableHashMap.empty<string, FileReading>()
  const changed = MutableHashSet.empty<number>()

  /** What is known of a file as it is now, or nothing where the machine does not say when it changed. */
  const knownOf = Effect.fnUntraced(function* (file: string): Effect.fn.Return<O.Option<FileReading>> {
    const info = yield* fs.stat(file).pipe(Effect.option)
    const now = O.flatMap(info, ({ size, mtime }) =>
      O.map(mtime, (changedAt) =>
        FileReading.make({
          file,
          size: Number(size),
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
    <Read>({
      had,
      with: withRead
    }: {
      readonly had: (reading: FileReading) => O.Option<Read>
      readonly with: (read: O.Option<Read>) => Partial<Pick<FileReading, "model" | "looked" | "read">>
    }): Recall<Read> =>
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
                MutableHashMap.set(asked, file, Struct.assign(known.value, withRead(O.some(one))))
              })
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
        const text = yield* ReadingShelf.FromJson.encodeEffect(ReadingShelf.make({ madeBy, readings }))
        yield* savePrivateFile({ file: fileOf(shelf), text: packSegment(new TextEncoder().encode(text)) }).pipe(
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, path),
          Effect.scoped
        )
      }),
      { concurrency: 1, discard: true }
    )
  })

  return {
    readings: {
      model: recall({ had: ({ model }) => model, with: (model) => ({ model }) }),
      looked: recall({ had: ({ looked }) => looked, with: (looked) => ({ looked }) }),
      read: recall({ had: ({ read }) => read, with: (read) => ({ read }) })
    },
    save
  }
})

/**
 * The hash of the code and the settings that a transcript is read by, or nothing while the code has changes that are not
 * committed.
 *
 * @see {@link keepReadings} for what is kept under it
 * @category getters
 */
export const readBy = Effect.fn("agents.readBy")(function* (input: {
  readonly code: string
  readonly home: string
  readonly list: OwnerList
  readonly models: PrivateModelList
}): Effect.fn.Return<
  O.Option<string>,
  ViewStopped | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner
> {
  const digest = yield* Digest.Digest
  const git = (args: ReadonlyArray<string>) => runOutcomeReader({ program: "git", cwd: input.code, args })
  const version = yield* git(["rev-parse", "HEAD:packages"]).pipe(
    Effect.zip(git(["status", "--porcelain", "--", ":/packages"])),
    Effect.option
  )
  const committed = O.filter(version, ([, changes]) => Str.isEmpty(Str.trim(changes)))
  if (O.isNone(committed)) return O.none()
  const list = yield* Effect.flatMap(withRealFolders(input.list), OwnerList.FromJson.encodeEffect)
  const models = yield* PrivateModelList.FromJson.encodeEffect(input.models)
  const all = A.join([committed.value[0], input.home, list, models], "\n")
  const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(all))
  return O.some(hash)
})
