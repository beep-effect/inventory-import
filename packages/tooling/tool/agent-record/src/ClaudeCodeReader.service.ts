/**
 * The reader of Claude Code's own store, `~/.claude/projects`. Claude Code keeps a folder for each working directory a
 * session started in, named by that directory with every character but a letter or a digit written as a hyphen; in it,
 * each session's transcript `<session>.jsonl` and a folder `<session>/` of its sub-agents, workflow children, workflow
 * state and tool results. A session belongs to an enrolled repository when the working directory its own lines record
 * is a clone of it or a folder under one; a session whose lines record none is left out and counted.
 *
 * Each project folder is two sources: its `.jsonl` files, appended to and captured by byte offset, and its other
 * files, rewritten whole. The one thing not to break: no session is read past its first lines unless the working
 * directory they record is under an enrolled clone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { Enrollment } from "@beep/agent-record-model/Evidence"
import {
  AppendOnly,
  ByteRange,
  CaptureMethod,
  Cursor,
  Rewritten,
  Source,
  WholeFile
} from "@beep/agent-record-model/Evidence"
import type { ReadRequest, SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles, SourceReader } from "@beep/agent-record-model/SourceReader"

import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"

/** The most of a transcript read at once; a run reads on until the file holds nothing new. */
const window = 16 * 1024 * 1024

/** How far into a transcript the reader looks for the working directory before it counts the session unjudged. */
const cwdWindow = 1024 * 1024

const newline = 0x0a

/**
 * The name Claude Code gives the folder of a working directory: every character but a letter or a digit written as a
 * hyphen.
 *
 * @category combinators
 */
export const projectFolder = (directory: string): string => Str.replace(/[^A-Za-z0-9]/g, "-")(directory)

/** A line that records the working directory; every other key is read past. */
const CwdLine = S.fromJsonString(S.Struct({ cwd: S.NonEmptyString }))
const readCwd = S.decodeUnknownOption(CwdLine)

/**
 * The working directory a transcript's first lines record, if one does within the window read.
 *
 * @category combinators
 */
export const recordedCwd = (text: string): O.Option<string> =>
  A.findFirst(Str.split(text, "\n"), (line) => O.map(readCwd(line), (decoded) => decoded.cwd))

/**
 * Whether a working directory is a clone or a folder under one.
 *
 * @category combinators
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

/** The last newline's index, if the bytes hold one. */
const lastNewline = (bytes: Uint8Array): O.Option<number> => {
  // A typed array, which effect/Array does not take: the last newline found by walking back from the end.
  let at = bytes.length - 1
  while (at >= 0 && bytes[at] !== newline) at -= 1
  return at >= 0 ? O.some(at) : O.none()
}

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

  const unreadable =
    (file: string) =>
    (error: { readonly message: string }): SourceUnreadable =>
      SourceUnreadable.make({
        file,
        reason: Str.isNonEmpty(error.message) ? error.message : "the platform said nothing"
      })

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
      ? yield* fs.readDirectory(options.projects).pipe(Effect.mapError(unreadable(options.projects)))
      : A.empty<string>()
    return A.flatMap(enrollment.repositories, (repository) => {
      const clones = clonesOf(repository)
      const held = A.filter(A.sort(folders, Str.Order), mayHold(clones))
      const roots = A.isReadonlyArrayNonEmpty(held)
        ? A.map(held, (folder) => path.join(options.projects, folder))
        : A.map(A.take(clones, 1), (clone) => path.join(options.projects, projectFolder(clone)))
      return A.flatMap(roots, (root) => [
        Source.make({ harness: "claude-code", repository, root, capture: AppendOnly.make({}) }),
        Source.make({ harness: "claude-code", repository, root, capture: Rewritten.make({}) })
      ])
    })
  })

  /** The working directory a transcript records, read from its first lines. */
  const cwdOf = Effect.fn("ClaudeCodeReader.cwdOf")(function* (
    file: string
  ): Effect.fn.Return<O.Option<string>, SourceUnreadable> {
    const head = yield* Effect.scoped(
      Effect.flatMap(fs.open(file), (handle) => handle.readAlloc(cwdWindow, { position: BigInt(0) }))
    ).pipe(Effect.mapError(unreadable(file)))
    return O.flatMap(head, (bytes) => recordedCwd(new TextDecoder().decode(bytes)))
  })

  /** Every file under a session's folder, relative to the root. */
  const sessionFiles = Effect.fn("ClaudeCodeReader.sessionFiles")(function* (where: {
    readonly root: string
    readonly session: string
  }): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
    const { root, session } = where
    const folder = path.join(root, session)
    if (!(yield* exists(folder))) return A.empty<string>()
    const entries = yield* fs.readDirectory(folder, { recursive: true }).pipe(Effect.mapError(unreadable(folder)))
    const files = yield* Effect.filter(
      entries,
      (entry) =>
        fs.stat(path.join(folder, entry)).pipe(
          Effect.mapBoth({
            onFailure: unreadable(path.join(folder, entry)),
            onSuccess: (info) => info.type === "File"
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
    const entries = yield* fs.readDirectory(source.root).pipe(Effect.mapError(unreadable(source.root)))
    const transcripts = A.sort(A.filter(entries, isTranscript), Str.Order)
    const judged = yield* Effect.forEach(
      transcripts,
      (transcript) => Effect.map(cwdOf(path.join(source.root, transcript)), (cwd) => ({ transcript, cwd })),
      { concurrency: 1 }
    )
    const ours = A.filter(judged, ({ cwd }) => O.exists(cwd, isUnder(clones)))
    const unjudged = A.filter(judged, ({ cwd }) => O.isNone(cwd)).length
    const all = yield* Effect.forEach(
      ours,
      ({ transcript }) =>
        Effect.map(sessionFiles({ root: source.root, session: Str.slice(0, -".jsonl".length)(transcript) }), (inner) =>
          A.prepend(inner, transcript)
        ),
      { concurrency: 1 }
    )
    const transcriptsOnly = CaptureMethod.guards.appendOnly(source.capture)
    const kept = A.filter(A.flatten(all), (file) => (transcriptsOnly ? isTranscript(file) : !isTranscript(file)))
    // The unjudged sessions are counted once, by the source of the transcripts.
    return SourceFiles.make({ files: kept, unjudged: transcriptsOnly ? unjudged : 0 })
  })

  /** The whole lines of a transcript past an offset, or none when no new line has ended. */
  const readLines = Effect.fn("ClaudeCodeReader.readLines")(function* (at: {
    readonly file: string
    readonly from: number
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const { file, from } = at
    const size = yield* fs
      .stat(file)
      .pipe(Effect.mapBoth({ onFailure: unreadable(file), onSuccess: (info) => Number(ByteSize.toBigInt(info.size)) }))
    if (size < from) {
      return yield* SourceUnreadable.make({
        file,
        reason: `it holds ${size} bytes, fewer than the ${from} already captured, so it was not only appended to`
      })
    }
    const readFrom = (length: number) =>
      Effect.scoped(
        Effect.flatMap(fs.open(file), (handle) => handle.readAlloc(length, { position: BigInt(from) }))
      ).pipe(Effect.mapError(unreadable(file)))
    const first = yield* readFrom(Math.min(window, size - from))
    // A line longer than the window is read whole: a window with no newline is read on to the end of the file.
    const bytes = yield* O.match(first, {
      onNone: () => Effect.succeed(O.none<Uint8Array>()),
      onSome: (got) =>
        O.isNone(lastNewline(got)) && got.length < size - from ? readFrom(size - from) : Effect.succeedSome(got)
    })
    return O.flatMap(bytes, (got) =>
      O.map(lastNewline(got), (at) =>
        Chunk.make({ cursor: ByteRange.make({ from, to: from + at + 1 }), bytes: got.subarray(0, at + 1) })
      )
    )
  })

  const read: SourceReaderShape["read"] = Effect.fn("ClaudeCodeReader.read")(function* (
    request: ReadRequest
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const file = path.join(request.source.root, request.file)
    if (CaptureMethod.guards.appendOnly(request.source.capture)) {
      const from = O.match(O.filter(request.after, Cursor.guards.bytes), {
        onNone: () => 0,
        onSome: (cursor) => cursor.to
      })
      return yield* readLines({ file, from })
    }
    const bytes = yield* fs.readFile(file).pipe(Effect.mapError(unreadable(file)))
    return O.some(Chunk.make({ cursor: WholeFile.make({}), bytes }))
  })

  return SourceReader.of({ sources, files, read })
})
