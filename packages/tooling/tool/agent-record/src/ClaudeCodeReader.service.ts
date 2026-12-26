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
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { Enrollment } from "@beep/agent-record-model/Evidence"
import { AppendOnly, ByteRange, CaptureMethod, Rewritten, Source, WholeFile } from "@beep/agent-record-model/Evidence"
import type { ReadRequest, SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles, SourceReader } from "@beep/agent-record-model/SourceReader"
import { withStatics } from "@beep/schema/SchemaUtils"

import { bytesCaptured, readLines } from "./CaptureFile.task.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { namesPrivateModel, settledLength } from "./PrivateModels.rules.ts"
import { nextModelIsPrivate } from "./PrivateModels.task.ts"
import { Standing, makePrivateSessions } from "./PrivateSessions.task.ts"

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
  /** The private models, whose sessions it gives nothing of. */
  readonly models: PrivateModelList
}): Effect.fn.Return<SourceReaderShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const sessionsJudged = yield* makePrivateSessions(options)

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

  const files: SourceReaderShape["files"] = Effect.fn("ClaudeCodeReader.files")(function* (
    source: Source
  ): Effect.fn.Return<SourceFiles, SourceUnreadable> {
    const clones = clonesOf(source.repository)
    const entries = yield* fs.readDirectory(source.root).pipe(Effect.mapError(SourceUnreadable.fromError(source.root)))
    const transcripts = A.sort(A.filter(entries, isTranscript), Str.Order)
    const opened = yield* Effect.forEach(
      transcripts,
      (transcript) =>
        cwdOf(path.join(source.root, transcript)).pipe(
          Effect.map((cwd) => ({ transcript, cwd })),
          Effect.result
        ),
      { concurrency: 1 }
    )
    const judged = A.getSuccesses(opened)
    const ours = A.filter(judged, ({ cwd }) => O.exists(cwd, isUnder(clones)))
    const unjudged = A.filter(judged, ({ cwd }) => O.isNone(cwd)).length
    const looked = yield* Effect.forEach(
      ours,
      ({ transcript }) => Effect.result(sessionsJudged.judge({ root: source.root, transcript })),
      { concurrency: 1 }
    )
    // Nobody can say whose a session is while a transcript of it cannot be read, so all of it waits.
    const sessions = A.getSuccesses(looked)
    // A session goes with everything in its folder. One that waits has none here, and the next run looks at it again.
    const all = A.flatMap(sessions, ({ held }) => held)
    const transcriptsOnly = CaptureMethod.guards.AppendOnly(source.capture)
    const kept = A.filter(all, (file) => (transcriptsOnly ? isTranscript(file) : !isTranscript(file)))
    // What is left out is counted once, by the source of the transcripts.
    if (!transcriptsOnly) return SourceFiles.make({ files: kept, unjudged: 0 })
    return SourceFiles.make({
      files: kept,
      unread: [...A.getFailures(opened), ...A.getFailures(looked)],
      unjudged,
      withheld: A.countBy(sessions, ({ standing }) => standing === Standing.Enum.Private),
      sourceGone: A.countBy(sessions, ({ standing }) => standing === Standing.Enum.SourceGone),
      waiting: A.countBy(sessions, ({ standing }) => standing === Standing.Enum.ModelUnknown)
    })
  })

  /**
   * As much of some whole lines as it is known of under which model they were written. What stands after the last answer
   * waits for the next one, since a session can go on under a private model that no line names yet. Lines with no answer
   * among them are judged by the first one after them.
   */
  const settledIn = Effect.fn("ClaudeCodeReader.settledIn")(function* (read: {
    readonly file: string
    readonly from: number
    readonly whole: Chunk
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const { file, from, whole } = read
    const length = settledLength(whole.bytes)
    if (length > 0)
      return O.some(
        Chunk.make({
          cursor: ByteRange.make({ from, to: from + length }),
          bytes: whole.bytes.subarray(0, length),
          isLast: whole.isLast
        })
      )
    if (whole.isLast) return O.none()
    const next = yield* nextModelIsPrivate({ file, from: from + whole.bytes.length, models: options.models }).pipe(
      Effect.provideService(FileSystem.FileSystem, fs)
    )
    return O.contains(next, false) ? O.some(whole) : O.none()
  })

  /**
   * What was read of a file, or nothing where its session went on under a private model since it was judged, or where the
   * file has to wait for the session's next answer. The transcripts are looked at after the file was read, so what is
   * given out was there before.
   */
  const stillOrdinary = (given: { readonly request: ReadRequest; readonly chunk: O.Option<Chunk> }) => {
    const { root } = given.request.source
    const { file } = given.request
    return O.match(given.chunk, {
      onNone: () => Effect.succeedNone,
      onSome: (chunk) =>
        sessionsJudged
          .mayKeep({ root, file, isConversation: isConversation(file) })
          .pipe(Effect.map((isKept) => (isKept ? O.some(chunk) : O.none())))
    })
  }

  /** The whole lines of a transcript past an offset, or none when no new line has ended that can be kept. */
  const read: SourceReaderShape["read"] = Effect.fn("ClaudeCodeReader.read")(function* (
    request: ReadRequest
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const file = path.join(request.source.root, request.file)
    if (CaptureMethod.guards.AppendOnly(request.source.capture)) {
      const from = bytesCaptured(request.after)
      const chunk = yield* readLines({ file, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
      // The session can have gone on since its files were listed.
      const ordinary = O.filter(
        chunk,
        ({ bytes }) => !namesPrivateModel({ lines: new TextDecoder().decode(bytes), models: options.models })
      )
      if (!isConversation(request.file)) return yield* stillOrdinary({ request, chunk: ordinary })
      const settled = yield* ordinary.pipe(
        O.map((whole) => settledIn({ file, from, whole })),
        Effect.transposeOption,
        Effect.map(O.flatten)
      )
      return yield* stillOrdinary({ request, chunk: settled })
    }
    const bytes = yield* fs.readFile(file).pipe(Effect.mapError(SourceUnreadable.fromError(file)))
    const chunk = Chunk.make({ cursor: WholeFile.make({}), bytes, isLast: true })
    return yield* stillOrdinary({ request, chunk: O.some(chunk) })
  })

  return SourceReader.of({ sources, files, read })
})
