/**
 * Write one stored session back to files, and compare each that this machine captured with its original.
 *
 * **Gotchas**
 *
 * The one thing not to break: nothing is ever written over, and an original is only read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Bytes from "effect/Bytes"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import { Harness } from "@beep/agent-record-model/Common"
import { Redactor } from "@beep/agent-record-model/Redactor"

import { RestoreStopped } from "./AgentRecordTool.errors.ts"
import type { LoadedPart, Located, Sender } from "./Rebuild.task.ts"
import { collectEvidence, makeFileOpener, withoutRefused } from "./Rebuild.task.ts"
import type { LeftOut } from "./RefusedSessions.rules.ts"
import { nothingFound, problemOfFile, problemsOfRuns } from "./RestoreProblem.rules.ts"
import type { Compared, LaidOut, NotCompared, Restored, RestoredFile, Stretch } from "./RestoredFile.rules.ts"
import { layOut } from "./RestoredFile.rules.ts"
import { isBesideParent, sessionOf } from "./SessionFile.rules.ts"

type Failure = PlatformError.PlatformError | RestoreStopped

/** The files of one place, whichever repository each part of them was captured for. */
const placeOf = ({ segment }: Located): string =>
  A.join([segment.writer.person, segment.writer.machine, segment.source.root, segment.file], "\n")

/** The newest first, since the opener keeps the first of equal texts: a file that went back to an old text is new. */
const newestFirst = Order.flip(Order.mapInput(DateTime.Order, ({ segment }: Located) => segment.capturedAt))

/** Whether a file was captured by the machine given. A GitHub login is the same in any case. */
const isFrom = ({ writer, own }: { readonly writer: Sender; readonly own: Sender }): boolean =>
  writer.machine === own.machine && Str.toLowerCase(writer.person) === Str.toLowerCase(own.person)

/** Compare each stretch with the same bytes of the original, put through the redactor as the capture did. */
const compareWith = Effect.fn("agents.compareWith")(function* (input: {
  readonly original: string
  readonly laid: LaidOut
}): Effect.fn.Return<
  Result.Result<Compared, NotCompared>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Redactor
> {
  const fs = yield* FileSystem.FileSystem
  const redactor = yield* Redactor
  const { original, laid } = input
  if (!(yield* fs.exists(original))) return Result.fail("NoOriginal")
  const info = yield* fs.stat(original)
  const size = Number(ByteSize.toBigInt(info.size))
  const isSame = Effect.fnUntraced(function* ({
    bytes,
    range
  }: Stretch): Effect.fn.Return<boolean, PlatformError.PlatformError> {
    const { from, to } = O.getOrElse(range, () => ({ from: 0, to: size }))
    const read = yield* fs.open(original).pipe(
      Effect.flatMap((handle) => handle.readAlloc(to - from, { position: BigInt(from) })),
      Effect.scoped
    )
    const expected = yield* redactor.redact(O.getOrElse(read, () => new Uint8Array()))
    return Bytes.Equivalence(expected.bytes, bytes)
  })
  const same = yield* Effect.forEach(laid.stretches, isSame, { concurrency: 1 })
  const different = A.countBy(same, (one) => !one)
  // A file that is stored whole changes all at once, so one written to since then says nothing of what was stored. The
  // time is read after the bytes, so that a write between the two is seen.
  const { mtime } = yield* fs.stat(original)
  const isRewritten = O.exists(O.all({ written: mtime, read: laid.wholeAt }), ({ written, read }) =>
    DateTime.isGreaterThan(DateTime.fromDateUnsafe(written), read)
  )
  if (different > 0 && isRewritten) return Result.fail("Rewritten")
  return Result.succeed({ different, later: laid.reach === 0 ? 0 : Num.max(size - laid.reach, 0) })
})

/** Compare what this machine captured itself. Another one can have a file of its own at the same path. */
const compareOwn = Effect.fn("agents.compareOwn")(function* (input: {
  readonly original: string
  readonly laid: LaidOut
  readonly writer: Sender
  readonly own: O.Option<Sender>
}): Effect.fn.Return<Result.Result<Compared, NotCompared>, never, FileSystem.FileSystem | Redactor> {
  const { laid, original, own, writer } = input
  if (O.isNone(own)) return Result.fail("NoName")
  if (!isFrom({ writer, own: own.value })) return Result.fail("OtherMachine")
  return yield* compareWith({ original, laid }).pipe(
    Effect.catchTag("PlatformError", () => Effect.succeed(Result.fail<NotCompared>("Unreadable")))
  )
})

/** Make the folder that the files go into, for this person alone. One that is there already is left as it is. */
const makeOwnFolder = Effect.fn("agents.makeOwnFolder")(function* (
  to: string
): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(path.dirname(to), { recursive: true })
  yield* fs
    .makeDirectory(to, { mode: 0o700 })
    .pipe(
      Effect.catchReason("PlatformError", "AlreadyExists", () =>
        Effect.fail(RestoreStopped.make({ reason: `${to} is already there. Give a folder that does not exist yet.` }))
      )
    )
})

/** One stored file, and whether it is of the session, which nothing says of a file that cannot be opened. */
interface Opened {
  readonly first: Located["segment"]
  readonly parts: ReadonlyArray<LoadedPart>
  readonly belongs: "Yes" | "No" | "Unknown"
}

/**
 * Write every stored file of one Claude Code session into a new folder, and compare each with its original.
 *
 * **Details**
 *
 * A file goes under the person and the machine that captured it and then its own path there. Should two files still have
 * one place, the second stops the restore. A sub-agent's file that older versions kept beside its session's is found by
 * the session that its lines name. What could not be read of the store comes back beside the files.
 *
 * **Gotchas**
 *
 * The comparison replaces the secrets that this machine knows now. One that was changed since the capture makes a range
 * differ.
 *
 * @see {@link hasFault} for whether what came back is whole and right
 * @category programs
 */
export const restoreSession = Effect.fn("agents.restoreSession")(function* (input: {
  readonly data: string
  readonly sessionId: string
  /** The folder to make. It must not exist. */
  readonly to: string
  readonly senders?: HashMap.HashMap<string, Sender>
  readonly refused?: LeftOut
  /** The name this machine captures under, or nothing when it has none. Only its own captures are compared. */
  readonly own: O.Option<Sender>
}): Effect.fn.Return<Restored, Failure, FileSystem.FileSystem | Path.Path | Digest.Digest | Redactor> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, own, refused, senders, sessionId, to } = input
  const { segments: stored, ...runs } = yield* collectEvidence({
    data,
    ...(senders === undefined ? {} : { senders }),
    ...(refused === undefined ? {} : { refused })
  })
  const { segments } = withoutRefused({ segments: stored, refused })
  const claude = A.filter(segments, ({ segment }) => Harness.is.ClaudeCode(segment.source.harness))
  const openFile = yield* makeFileOpener(data)
  const isNamed = ({ segment }: Located) =>
    O.contains(sessionOf({ harness: segment.source.harness, file: segment.file }), sessionId)
  const named = A.filter(claude, isNamed)
  const folders = HashSet.fromIterable(A.map(named, ({ segment }) => segment.source.root))
  const beside = A.filter(
    claude,
    (one) => HashSet.has(folders, one.segment.source.root) && isBesideParent(one.segment.file) && !isNamed(one)
  )
  const namesIt = (text: string) => Str.includes(`"sessionId":"${sessionId}"`)(text)
  const opened = yield* Effect.forEach(
    R.values(A.groupBy([...named, ...beside], placeOf)),
    Effect.fnUntraced(function* (group): Effect.fn.Return<Opened, PlatformError.PlatformError> {
      const first = A.headNonEmpty(group)
      const parts = yield* openFile({ group: A.sort(group, newestFirst) })
      const isOfSession =
        isNamed(first) ||
        A.some(parts, ({ bytes }) => O.exists(bytes, (given) => namesIt(new TextDecoder().decode(given))))
      const opened = { first: first.segment, parts }
      if (isOfSession) return { ...opened, belongs: "Yes" }
      return { ...opened, belongs: A.some(parts, ({ bytes }) => O.isSome(bytes)) ? "No" : "Unknown" }
    }),
    { concurrency: 1 }
  )
  const found = A.filter(opened, ({ belongs }) => belongs === "Yes")
  const hidden = A.filter(opened, ({ belongs }) => belongs === "Unknown")
  const problems = [
    ...problemsOfRuns(runs),
    ...A.map(hidden, ({ first }) => problemOfFile(path.join(first.source.root, first.file)))
  ]
  if (!A.isReadonlyArrayNonEmpty(found)) return yield* RestoreStopped.make({ reason: nothingFound(problems) })
  yield* makeOwnFolder(to)
  const files = yield* Effect.forEach(
    found,
    Effect.fnUntraced(function* ({
      first,
      parts
    }): Effect.fn.Return<RestoredFile, Failure, FileSystem.FileSystem | Redactor> {
      const original = path.join(first.source.root, first.file)
      const machine = path.join(to, first.writer.person, first.writer.machine)
      const written = path.join(machine, original)
      if (!Str.startsWith(`${machine}${path.sep}`)(written))
        return yield* RestoreStopped.make({ reason: "A stored file names a place outside its folder." })
      const laid = layOut(parts)
      const counts = Struct.omit(laid, ["stretches", "reach", "wholeAt"])
      yield* fs.makeDirectory(path.dirname(written), { recursive: true, mode: 0o700 })
      yield* fs
        .writeFile(written, Bytes.concat(A.map(laid.stretches, ({ bytes }) => bytes)), { flag: "wx", mode: 0o600 })
        .pipe(
          Effect.catchReason("PlatformError", "AlreadyExists", () =>
            Effect.fail(
              RestoreStopped.make({
                reason: `Two stored files belong at ${written}. The second was not written, nor any after it.`
              })
            )
          )
        )
      return { ...counts, written, compared: yield* compareOwn({ original, laid, own, writer: first.writer }) }
    }),
    { concurrency: 1 }
  )
  return { files, problems }
})
