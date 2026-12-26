/**
 * The reader of Claude Code's store, which gives a capture what the run's plan names. Claude Code keeps a folder for each
 * working directory a session started in; in it, each session's transcript `<session>.jsonl` and a folder `<session>/` of
 * its sub-agents, workflow children, workflow state and tool results.
 *
 * **Details**
 *
 * Each project folder is two sources: its `.jsonl` files, appended to and captured by byte offset, and its other files,
 * rewritten whole. The one thing not to break: nothing is given out that was not there when the thread was judged to be
 * the person's own, and nothing of a session in which a private model ran. What was added since waits for the next run.
 *
 * @see {@link CapturePlan} for what decides which files these are
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { flow, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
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

import { bytesCaptured, proofOf, readLines, readRange } from "./CaptureFile.task.ts"
import type { ChosenFile } from "./CapturePlan.rules.ts"
import { isTranscript } from "./CapturePlan.rules.ts"
import type { CapturePlan } from "./CapturePlan.task.ts"
import type { FileReadings } from "./FileReadings.task.ts"
import { lastNewline } from "./LineEnds.rules.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"
import { namesPrivateModel, settledLength } from "./PrivateModels.rules.ts"
import { nextModelIsPrivate } from "./PrivateModels.task.ts"
import { Standing, makePrivateSessions } from "./PrivateSessions.task.ts"

/** Whether a file holds what a model was asked and answered. A workflow's journal ends the same way and names no model. */
const isConversation = (file: string): boolean => /^[^/]+\.jsonl$|\/agent-[^/]+\.jsonl$/.test(file)

/** The bytes up to a length, cut after their last whole line, or nothing where no line ends in them. */
const wholeLinesWithin =
  (length: number) =>
  (chunk: Chunk): O.Option<Chunk> => {
    if (chunk.bytes.length <= length) return O.some(chunk)
    const from = bytesCaptured(O.some(chunk.cursor)) - chunk.bytes.length
    return lastNewline(chunk.bytes.subarray(0, Num.max(0, length))).pipe(
      O.map((at) =>
        Chunk.make({
          cursor: ByteRange.make({ from, to: from + at + 1 }),
          bytes: chunk.bytes.subarray(0, at + 1),
          isLast: true
        })
      )
    )
  }

/**
 * The reader of Claude Code's store for one run, and which sessions it could not give whole
 *
 * @category models
 */
export interface ClaudeCodeReader {
  readonly reader: SourceReaderShape
  /** The planned sessions that were held back or could not be read, for the next run to look at again. */
  readonly heldBack: Effect.Effect<HashSet.HashSet<string>>
}

/**
 * The reader of Claude Code's store for one run's plan.
 *
 * @category constructors
 */
export const makeClaudeCodeReader = Effect.fn("makeClaudeCodeReader")(function* (options: {
  readonly plan: Pick<CapturePlan, "places" | "sources">
  /** The private models, whose sessions it gives nothing of. */
  readonly models: PrivateModelList
  /** What earlier runs read. Without it every transcript asked for is read. */
  readonly readings?: FileReadings
}): Effect.fn.Return<ClaudeCodeReader, never, FileSystem.FileSystem | Path.Path | Digest.Digest> {
  const { plan, ...reading } = options
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const digest = yield* Digest.Digest
  const sessionsJudged = yield* makePrivateSessions({ ...reading, projects: plan.places })
  const held = yield* Ref.make(HashSet.empty<string>())
  /** The size and the time of change that each transcript had when it was found to begin with all that was judged. */
  const proven = yield* Ref.make(HashMap.empty<string, string>())
  const holdBack = (session: string) => Ref.update(held, HashSet.add(session))
  const planned = HashMap.fromIterable(
    A.flatMap(plan.sources, ({ root, files }) => A.map(files, (one) => [path.join(root, one.file), one] as const))
  )

  const sources: SourceReaderShape["sources"] = () =>
    Effect.succeed(
      A.flatMap(plan.sources, ({ root, repository }) => [
        Source.make({ harness: "ClaudeCode", repository, root, capture: AppendOnly.make({}) }),
        Source.make({ harness: "ClaudeCode", repository, root, capture: Rewritten.make({}) })
      ])
    )

  const files: SourceReaderShape["files"] = Effect.fn("ClaudeCodeReader.files")(function* (
    source: Source
  ): Effect.fn.Return<SourceFiles, SourceUnreadable> {
    const own = pipe(
      A.filter(plan.sources, ({ root, repository }) => root === source.root && repository === source.repository),
      A.flatMap((one) => one.files)
    )
    // The entry of the project folder that a file is of: a transcript, or the folder of a session's other files. Each
    // copy is judged where it stands.
    const entries = A.groupBy(own, ({ root, file }) => `${root}\n${Str.replace(/(?:\.jsonl)?(?:\/.*)?$/, "")(file)}`)
    const looked = yield* Effect.forEach(
      R.toEntries(entries),
      ([, some]) => {
        const [{ session, root, file }] = some
        const transcript = `${Str.replace(/(?:\.jsonl)?(?:\/.*)?$/, "")(file)}.jsonl`
        return sessionsJudged.judge({ root, transcript }).pipe(
          Effect.tapError(() => holdBack(session)),
          Effect.tap(({ standing }) => (standing === Standing.Enum.Ordinary ? Effect.void : holdBack(session))),
          Effect.map((judged) => ({
            standing: judged.standing,
            files: A.filter(
              A.map(some, (one) => one.file),
              (one) => A.contains(judged.held, one)
            )
          })),
          Effect.result
        )
      },
      { concurrency: 1 }
    )
    // Nobody can say whose a session is while a transcript of it cannot be read, so all of it waits.
    const sessions = A.getSuccesses(looked)
    const transcriptsOnly = CaptureMethod.guards.AppendOnly(source.capture)
    const kept = A.filter(
      A.flatMap(sessions, (one) => one.files),
      (file) => isTranscript(file) === transcriptsOnly
    )
    // What is left out is counted once, by the source of the transcripts.
    if (!transcriptsOnly) return SourceFiles.make({ files: kept, unjudged: 0 })
    return SourceFiles.make({
      files: kept,
      unread: A.getFailures(looked),
      unjudged: 0,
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
  const stillOrdinary = (given: { readonly planned: ChosenFile; readonly chunk: O.Option<Chunk> }) => {
    const { root, file } = given.planned
    return O.match(given.chunk, {
      onNone: () => Effect.succeedNone,
      onSome: (chunk) =>
        sessionsJudged
          .mayKeep({ root, file, isConversation: isConversation(file) })
          .pipe(Effect.map((isKept) => (isKept ? O.some(chunk) : O.none())))
    })
  }

  /**
   * Stops at a transcript that was not only added to since the last capture of it or of another copy. The offset of that
   * capture says nothing about it then.
   */
  const onlyAddedTo = Effect.fn("ClaudeCodeReader.onlyAddedTo")(function* (given: {
    readonly planned: ChosenFile
    readonly from: number
  }): Effect.fn.Return<void, SourceUnreadable> {
    const { planned: before, from } = given
    const file = path.join(before.root, before.file)
    const read = (range: { readonly from: number; readonly to: number }) =>
      readRange({ file, ...range }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
    const isCaptured = yield* before.last.pipe(
      O.filter(({ cursor }) => Cursor.guards.Bytes(cursor) && cursor.to === from),
      O.map((last) =>
        Cursor.guards.Bytes(last.cursor)
          ? Effect.flatMap(read(last.cursor), (bytes) =>
              digest
                .digestHex(
                  Digest.sha256,
                  O.getOrElse(bytes, () => new Uint8Array())
                )
                .pipe(
                  Effect.mapBoth({
                    onFailure: SourceUnreadable.fromError(file),
                    onSuccess: (hash) => hash === last.read
                  })
                )
            )
          : Effect.succeed(true)
      ),
      O.getOrElse(() => Effect.succeed(true))
    )
    if (isCaptured) return
    // It stays so at every run, until somebody looks at it.
    return yield* SourceUnreadable.make({
      file,
      reason: "lines captured before were changed, so nothing more of this session is kept"
    })
  })

  /**
   * Stops at a transcript that does not begin with all that was judged. It is for after some of it was read, so what was
   * read stood there with what was judged. Of a file that did not change since it was proven, nothing is read again.
   */
  const asJudged = Effect.fn("ClaudeCodeReader.asJudged")(function* (
    before: ChosenFile
  ): Effect.fn.Return<void, SourceUnreadable> {
    const file = path.join(before.root, before.file)
    if (before.proof === undefined) return
    const { size, mtime } = yield* fs.stat(file).pipe(Effect.mapError(SourceUnreadable.fromError(file)))
    const now = `${size}\n${O.match(mtime, { onNone: () => "", onSome: (at) => `${at.getTime()}` })}`
    const isKnown = yield* Ref.get(proven).pipe(Effect.map(flow(HashMap.get(file), O.contains(now))))
    if (O.isSome(mtime) && isKnown) return
    const { hash } = yield* proofOf({ file, size: before.proof.size }).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Digest.Digest, digest)
    )
    if (hash === before.proof.hash) return yield* Ref.update(proven, HashMap.set(file, now))
    return yield* SourceUnreadable.make({ file, reason: "it was not only appended to since it was judged" })
  })

  /** The whole lines that a transcript held when it was planned, past an offset, or none when none can be kept. */
  const readTranscript = Effect.fn("ClaudeCodeReader.readTranscript")(function* (given: {
    readonly request: ReadRequest
    readonly planned: ChosenFile
  }): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const { request, planned: before } = given
    const { size } = before
    const file = path.join(before.root, before.file)
    const from = bytesCaptured(request.after)
    yield* onlyAddedTo({ planned: before, from })
    const chunk = yield* readLines({ file, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
    yield* asJudged(before)
    // The session can have gone on since its files were judged.
    const ordinary = chunk.pipe(
      O.flatMap(wholeLinesWithin(size - from)),
      O.filter(({ bytes }) => !namesPrivateModel({ lines: new TextDecoder().decode(bytes), models: options.models }))
    )
    if (!isConversation(before.file)) return yield* stillOrdinary({ planned: before, chunk: ordinary })
    const settled = yield* ordinary.pipe(
      O.map((whole) => settledIn({ file, from, whole })),
      Effect.transposeOption,
      Effect.map(O.flatten)
    )
    return yield* stillOrdinary({ planned: before, chunk: settled })
  })

  /** A file that is written whole, or nothing where it was written again since it was planned. */
  const readRewritten = Effect.fn("ClaudeCodeReader.readRewritten")(function* (
    before: ChosenFile
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const file = path.join(before.root, before.file)
    const [bytes, { mtime }] = yield* fs
      .readFile(file)
      .pipe(Effect.zip(fs.stat(file)), Effect.mapError(SourceUnreadable.fromError(file)))
    const isSame = bytes.length === before.size && O.exists(mtime, (at) => at.getTime() === before.changedAt)
    const chunk = Chunk.make({ cursor: WholeFile.make({}), bytes, isLast: true, changedAt: O.some(before.changedAt) })
    return yield* stillOrdinary({ planned: before, chunk: isSame ? O.some(chunk) : O.none() })
  })

  /** What a planned file held when its session was judged, past the last capture of it. */
  const read: SourceReaderShape["read"] = Effect.fn("ClaudeCodeReader.read")(function* (
    request: ReadRequest
  ): Effect.fn.Return<O.Option<Chunk>, SourceUnreadable> {
    const one = HashMap.get(planned, path.join(request.source.root, request.file))
    if (O.isNone(one)) return O.none()
    const given = CaptureMethod.guards.AppendOnly(request.source.capture)
      ? readTranscript({ request, planned: one.value })
      : readRewritten(one.value)
    return yield* given.pipe(Effect.tapError(() => holdBack(one.value.session)))
  })

  return { reader: SourceReader.of({ sources, files, read }), heldBack: Ref.get(held) }
})
