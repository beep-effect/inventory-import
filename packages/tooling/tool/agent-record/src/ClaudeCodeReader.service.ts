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
 * directory they record is under an enrolled clone, and nothing of a session in which a private model ran is given out.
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
import { AppendOnly, ByteRange, CaptureMethod, Rewritten, Source, WholeFile } from "@beep/agent-record-model/Evidence"
import type { ReadRequest, SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles, SourceReader } from "@beep/agent-record-model/SourceReader"
import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import { bytesCaptured, readLines, readPieces } from "./CaptureFile.task.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { namesPrivateModel, runsPrivately, settledLength } from "./PrivateModels.rules.ts"

/** How far into a transcript the reader looks for the working directory before it counts the session unjudged. */
const headWindow = 1024 * 1024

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

/** Whether a file holds what a model was asked and answered. A workflow's journal ends the same way and names no model. */
const isConversation = (file: string): boolean => /^[^/]+\.jsonl$|\/agent-[^/]+\.jsonl$/.test(file)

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

  /** The working directory that a transcript's first lines record. */
  const cwdOf = Effect.fn("ClaudeCodeReader.cwdOf")(function* (
    file: string
  ): Effect.fn.Return<O.Option<string>, SourceUnreadable> {
    const head = yield* fs.open(file).pipe(
      Effect.flatMap((handle) => handle.readAlloc(headWindow, { position: BigInt(0) })),
      Effect.scoped,
      Effect.mapError(SourceUnreadable.fromError(file))
    )
    return O.flatMap(head, (bytes) => recordedCwd(new TextDecoder().decode(bytes)))
  })

  /** Whether a private model ran anywhere in a transcript, or nothing where it names no model. */
  const isPrivateIn = Effect.fn("ClaudeCodeReader.isPrivateIn")(function* (
    file: string
  ): Effect.fn.Return<O.Option<boolean>, SourceUnreadable> {
    return yield* readPieces(file).pipe(
      Stream.map(runsPrivately),
      Stream.takeUntil(O.contains(true)),
      Stream.runFold(O.none<boolean>, (before, piece) => O.orElse(piece, () => before)),
      Effect.provideService(FileSystem.FileSystem, fs)
    )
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

  /** A session's transcript and the files in its folder, and whether a private model ran in any transcript among them. */
  const sessionAt = Effect.fn("ClaudeCodeReader.sessionAt")(function* (at: {
    readonly root: string
    readonly transcript: string
  }): Effect.fn.Return<
    { readonly held: ReadonlyArray<string>; readonly isPrivate: O.Option<boolean> },
    SourceUnreadable
  > {
    const { root, transcript } = at
    const isPrivate = yield* isPrivateIn(path.join(root, transcript))
    if (!O.contains(isPrivate, false)) return { held: [], isPrivate }
    const inner = yield* sessionFiles({ root, session: Str.slice(0, -".jsonl".length)(transcript) })
    const within = yield* Effect.findFirst(A.filter(inner, isTranscript), (file) =>
      Effect.map(isPrivateIn(path.join(root, file)), O.contains(true))
    )
    return { held: A.prepend(inner, transcript), isPrivate: O.some(O.isSome(within)) }
  })

  const files: SourceReaderShape["files"] = Effect.fn("ClaudeCodeReader.files")(function* (
    source: Source
  ): Effect.fn.Return<SourceFiles, SourceUnreadable> {
    const clones = clonesOf(source.repository)
    const entries = yield* fs.readDirectory(source.root).pipe(Effect.mapError(SourceUnreadable.fromError(source.root)))
    const transcripts = A.sort(A.filter(entries, isTranscript), Str.Order)
    const judged = yield* Effect.forEach(
      transcripts,
      (transcript) => Effect.map(cwdOf(path.join(source.root, transcript)), (cwd) => ({ transcript, cwd })),
      { concurrency: 1 }
    )
    const ours = A.filter(judged, ({ cwd }) => O.exists(cwd, isUnder(clones)))
    const unjudged = A.filter(judged, ({ cwd }) => O.isNone(cwd)).length
    const sessions = yield* Effect.forEach(ours, ({ transcript }) => sessionAt({ root: source.root, transcript }), {
      concurrency: 1
    })
    // A session goes with everything in its folder. One that names no model yet is looked at again by the next run.
    const all = A.flatMap(sessions, ({ held, isPrivate }) => (O.contains(isPrivate, false) ? held : []))
    const transcriptsOnly = CaptureMethod.guards.AppendOnly(source.capture)
    const kept = A.filter(all, (file) => (transcriptsOnly ? isTranscript(file) : !isTranscript(file)))
    // What is left out is counted once, by the source of the transcripts.
    if (!transcriptsOnly) return SourceFiles.make({ files: kept, unjudged: 0 })
    return SourceFiles.make({
      files: kept,
      unjudged,
      withheld: A.countBy(sessions, ({ isPrivate }) => O.contains(isPrivate, true)),
      waiting: A.countBy(sessions, ({ isPrivate }) => O.isNone(isPrivate))
    })
  })

  /**
   * The whole lines of a transcript past an offset, or none when no new line has ended. What stands after the last
   * answer waits for the next one, since a session can go on under a private model that no line names yet.
   */
  const read: SourceReaderShape["read"] = Effect.fn("ClaudeCodeReader.read")(function* (
    request: ReadRequest
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const file = path.join(request.source.root, request.file)
    if (CaptureMethod.guards.AppendOnly(request.source.capture)) {
      const from = bytesCaptured(request.after)
      const chunk = yield* readLines({ file, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
      return chunk.pipe(
        // The session can have gone on since its files were listed.
        O.filter(({ bytes }) => !namesPrivateModel(new TextDecoder().decode(bytes))),
        O.flatMap((whole) => {
          if (!whole.isLast || !isConversation(request.file)) return O.some(whole)
          const length = settledLength(whole.bytes)
          return length === 0
            ? O.none()
            : O.some(
                Chunk.make({
                  cursor: ByteRange.make({ from, to: from + length }),
                  bytes: whole.bytes.subarray(0, length),
                  isLast: true
                })
              )
        })
      )
    }
    const bytes = yield* fs.readFile(file).pipe(Effect.mapError(SourceUnreadable.fromError(file)))
    return O.some(Chunk.make({ cursor: WholeFile.make({}), bytes, isLast: true }))
  })

  return SourceReader.of({ sources, files, read })
})
