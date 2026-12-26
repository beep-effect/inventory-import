/**
 * The reader of Claude Code's own store, `~/.claude/projects`. Claude Code keeps a folder for each working directory a
 * session started in, named by that directory with every character but a letter or a digit written as a hyphen; in it,
 * each session's transcript `<session>.jsonl` and a folder `<session>/` of its sub-agents, workflow children, workflow
 * state and tool results. A session belongs to an enrolled repository when the working directory its own lines record
 * is a clone of it or a folder under one; a session whose lines record none is left out and counted.
 *
 * **Details**
 *
 * Each project folder is two sources: its `.jsonl` files, appended to and captured by byte offset, and its other
 * files, rewritten whole. The one thing not to break: no session is read past its first lines unless the working
 * directory they record is under an enrolled clone, and nothing of a session that a private model ran is given out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { Enrollment } from "@beep/agent-record-model/Evidence"
import { AppendOnly, CaptureMethod, Rewritten, Source, WholeFile } from "@beep/agent-record-model/Evidence"
import type { ReadRequest, SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles, SourceReader } from "@beep/agent-record-model/SourceReader"
import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import { bytesCaptured, readLines } from "./CaptureFile.task.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { firstModelIsPrivate, namesPrivateModel } from "./PrivateModels.rules.ts"

/** How far into a transcript the reader looks for the working directory before it counts the session unjudged. */
const headWindow = 1024 * 1024

/** What the beginning of a transcript shows: its working directory, and whether the first model named is a private one. */
interface Head {
  readonly cwd: O.Option<string>
  readonly isPrivate: O.Option<boolean>
}

/**
 * The name Claude Code gives the folder of a working directory: every character but a letter or a digit written as a
 * hyphen.
 *
 * @category converting
 */
export const projectFolder = (directory: string): string => Str.replace(/[^A-Za-z0-9]/g, "-")(directory)

/** A line that records the working directory; every other key is read past. */
const CwdLine = S.fromJsonString(S.Struct({ cwd: S.NonEmptyString })).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * The working directory a transcript's first lines record, if one does within the window read.
 *
 * @category getters
 */
export const recordedCwd = (text: string): O.Option<string> =>
  A.findFirst(Str.split(text, "\n"), (line) => O.map(CwdLine.decodeUnknownOption(line), (decoded) => decoded.cwd))

/**
 * Whether a working directory is a clone or a folder under one.
 *
 * @category predicates
 */
export const isUnder =
  (clones: ReadonlyArray<string>) =>
  (directory: string): boolean =>
    A.some(clones, (clone) => directory === clone || Str.startsWith(`${clone}/`)(directory))

/** Whether a project folder may hold sessions of a clone: its name, or its name and a hyphen, begins the folder's. */
const mayHold =
  (clones: ReadonlyArray<string>) =>
  (folder: string): boolean =>
    A.some(clones, (clone) => folder === projectFolder(clone) || Str.startsWith(`${projectFolder(clone)}-`)(folder))

const isTranscript = Str.endsWith(".jsonl")

/**
 * The reader of Claude Code's store for the repositories the machine enrolled, made for one enrollment.
 *
 * @category constructors
 */
export const makeClaudeCodeReader = Effect.fn("makeClaudeCodeReader")(function* (options: {
  /** Claude Code's projects folder, `~/.claude/projects`. */
  readonly projects: string
  /** The machine's enrollment, with each repository's clones. */
  readonly enrollment: LocalEnrollment
}): Effect.fn.Return<SourceReaderShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const clonesOf = (repository: RepositoryName): ReadonlyArray<string> =>
    pipe(
      A.findFirst(options.enrollment.repositories, (enrolled) => enrolled.repository === repository),
      O.match({ onNone: () => A.empty<string>(), onSome: (enrolled) => enrolled.clones })
    )

  const exists = (file: string) => fs.exists(file).pipe(Effect.orElseSucceed(() => false))

  const sources: SourceReaderShape["sources"] = Effect.fn("ClaudeCodeReader.sources")(function* (
    enrollment: Enrollment
  ): Effect.fn.Return<ReadonlyArray<Source>, SourceUnreadable> {
    const folders = (yield* exists(options.projects))
      ? yield* fs.readDirectory(options.projects).pipe(Effect.mapError(SourceUnreadable.fromError(options.projects)))
      : A.empty<string>()
    return A.flatMap(enrollment.repositories, (repository) => {
      const clones = clonesOf(repository)
      const held = A.filter(A.sort(folders, Str.Order), mayHold(clones))
      const roots = A.isReadonlyArrayNonEmpty(held)
        ? A.map(held, (folder) => path.join(options.projects, folder))
        : A.map(A.take(clones, 1), (clone) => path.join(options.projects, projectFolder(clone)))
      return A.flatMap(roots, (root) => [
        Source.make({ harness: "ClaudeCode", repository, root, capture: AppendOnly.make({}) }),
        Source.make({ harness: "ClaudeCode", repository, root, capture: Rewritten.make({}) })
      ])
    })
  })

  /** Whether the first model that a whole transcript names is a private one, for a beginning longer than the first look. */
  const isPrivateIn = Effect.fn("ClaudeCodeReader.isPrivateIn")(function* (
    file: string
  ): Effect.fn.Return<O.Option<boolean>, SourceUnreadable> {
    return yield* Stream.paginate(0, (from) =>
      Effect.map(readLines({ file, from }), (chunk) => [
        chunk.pipe(
          O.flatMap(({ bytes }) => firstModelIsPrivate(new TextDecoder().decode(bytes))),
          O.toArray
        ),
        O.map(chunk, ({ cursor }) => bytesCaptured(O.some(cursor)))
      ])
    ).pipe(Stream.runHead, Effect.provideService(FileSystem.FileSystem, fs))
  })

  /** What a transcript's first lines show. The model is looked for only in a session of an enrolled clone. */
  const headOf = Effect.fn("ClaudeCodeReader.headOf")(function* (at: {
    readonly file: string
    readonly clones: ReadonlyArray<string>
  }): Effect.fn.Return<Head, SourceUnreadable> {
    const { file, clones } = at
    const head = yield* fs.open(file).pipe(
      Effect.flatMap((handle) => handle.readAlloc(headWindow, { position: BigInt(0) })),
      Effect.scoped,
      Effect.mapError(SourceUnreadable.fromError(file))
    )
    const lines = O.match(head, { onNone: () => "", onSome: (bytes) => new TextDecoder().decode(bytes) })
    const cwd = recordedCwd(lines)
    if (!O.exists(cwd, isUnder(clones))) return { cwd, isPrivate: O.none() }
    const isPrivate = firstModelIsPrivate(lines)
    return { cwd, isPrivate: O.isSome(isPrivate) ? isPrivate : yield* isPrivateIn(file) }
  })

  /** Every file under a session's folder, relative to the root. */
  const sessionFiles = Effect.fn("ClaudeCodeReader.sessionFiles")(function* (where: {
    readonly root: string
    readonly session: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { root, session } = where
    const folder = path.join(root, session)
    if (!(yield* exists(folder))) return A.empty<string>()
    const entries = yield* fs
      .readDirectory(folder, { recursive: true })
      .pipe(Effect.mapError(SourceUnreadable.fromError(folder)))
    const files = yield* Effect.filter(
      entries,
      (entry) =>
        fs.stat(path.join(folder, entry)).pipe(
          Effect.mapBoth({
            onFailure: SourceUnreadable.fromError(path.join(folder, entry)),
            onSuccess: (info) => FileType.is.File(info.type)
          })
        ),
      { concurrency: 1 }
    )
    return A.map(A.sort(files, Str.Order), (entry) => path.join(session, entry))
  })

  const files: SourceReaderShape["files"] = Effect.fn("ClaudeCodeReader.files")(function* (
    source: Source
  ): Effect.fn.Return<SourceFiles, SourceUnreadable> {
    const clones = clonesOf(source.repository)
    const entries = yield* fs.readDirectory(source.root).pipe(Effect.mapError(SourceUnreadable.fromError(source.root)))
    const transcripts = A.sort(A.filter(entries, isTranscript), Str.Order)
    const judged = yield* Effect.forEach(
      transcripts,
      (transcript) =>
        Effect.map(headOf({ file: path.join(source.root, transcript), clones }), (head) => ({ transcript, ...head })),
      { concurrency: 1 }
    )
    const ours = A.filter(judged, ({ cwd }) => O.exists(cwd, isUnder(clones)))
    const unjudged = A.filter(judged, ({ cwd }) => O.isNone(cwd)).length
    const all = yield* Effect.forEach(
      // A session goes with everything in its folder. One that names no model yet is looked at again by the next run.
      A.filter(ours, ({ isPrivate }) => O.contains(isPrivate, false)),
      ({ transcript }) =>
        Effect.map(sessionFiles({ root: source.root, session: Str.slice(0, -".jsonl".length)(transcript) }), (inner) =>
          A.prepend(inner, transcript)
        ),
      { concurrency: 1 }
    )
    const transcriptsOnly = CaptureMethod.guards.AppendOnly(source.capture)
    const kept = A.filter(A.flatten(all), (file) => (transcriptsOnly ? isTranscript(file) : !isTranscript(file)))
    // What is left out is counted once, by the source of the transcripts.
    if (!transcriptsOnly) return SourceFiles.make({ files: kept, unjudged: 0 })
    return SourceFiles.make({
      files: kept,
      unjudged,
      withheld: A.countBy(ours, ({ isPrivate }) => O.contains(isPrivate, true)),
      waiting: A.countBy(ours, ({ isPrivate }) => O.isNone(isPrivate))
    })
  })

  /**
   * The whole lines of a transcript past an offset, or none when no new line has ended. A session can go on under a
   * private model later, and then nothing from the lines that name it on is given out, by this run or by a later one.
   */
  const read: SourceReaderShape["read"] = Effect.fn("ClaudeCodeReader.read")(function* (
    request: ReadRequest
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const file = path.join(request.source.root, request.file)
    if (CaptureMethod.guards.AppendOnly(request.source.capture)) {
      const from = bytesCaptured(request.after)
      const chunk = yield* readLines({ file, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
      return O.filter(chunk, ({ bytes }) => !namesPrivateModel(new TextDecoder().decode(bytes)))
    }
    const bytes = yield* fs.readFile(file).pipe(Effect.mapError(SourceUnreadable.fromError(file)))
    return O.some(Chunk.make({ cursor: WholeFile.make({}), bytes, isLast: true }))
  })

  return SourceReader.of({ sources, files, read })
})
