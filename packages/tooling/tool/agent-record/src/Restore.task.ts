/**
 * Write one stored session back to files, and compare each with its original where that is still on this machine.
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
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { Harness } from "@beep/agent-record-model/Common"
import { Redactor } from "@beep/agent-record-model/Redactor"

import { RestoreStopped } from "./AgentRecordTool.errors.ts"
import type { LoadedPart, Located, Sender } from "./Rebuild.task.ts"
import { collectEvidence, makeFileOpener, withoutRefused } from "./Rebuild.task.ts"
import type { LeftOut } from "./RefusedSessions.rules.ts"
import type { Compared, LaidOut, RestoredFile, Stretch } from "./RestoredFile.rules.ts"
import { layOut } from "./RestoredFile.rules.ts"
import { isBesideParent, sessionOf } from "./SessionFile.rules.ts"

type Failure = PlatformError.PlatformError | RestoreStopped

/** The files of one place, whichever repository each part of them was captured for. */
const placeOf = ({ segment }: Located): string =>
  A.join([segment.writer.person, segment.writer.machine, segment.source.root, segment.file], "\n")

/** Compare each stretch with the same bytes of the original, put through the redactor as the capture did. */
const compareWith = Effect.fn("agents.compareWith")(function* (input: {
  readonly original: string
  readonly laid: LaidOut
}): Effect.fn.Return<O.Option<Compared>, PlatformError.PlatformError, FileSystem.FileSystem | Redactor> {
  const fs = yield* FileSystem.FileSystem
  const redactor = yield* Redactor
  const { original, laid } = input
  if (!(yield* fs.exists(original))) return O.none()
  const size = Number(ByteSize.toBigInt((yield* fs.stat(original)).size))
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
  return O.some({
    different: A.countBy(same, (one) => !one),
    later: laid.reach === 0 ? 0 : Num.max(size - laid.reach, 0)
  })
})

/**
 * Write every stored file of one Claude Code session into a new folder, and compare each with its original.
 *
 * **Details**
 *
 * A file goes under the name of the machine that captured it and then its own path there, so two copies never meet. A
 * sub-agent's file that older versions kept beside its session's is found by the session that its lines name.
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
}): Effect.fn.Return<
  ReadonlyArray<RestoredFile>,
  Failure,
  FileSystem.FileSystem | Path.Path | Digest.Digest | Redactor
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, refused, senders, sessionId, to } = input
  const { segments: stored } = yield* collectEvidence({ data, ...(senders === undefined ? {} : { senders }) })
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
    Effect.fnUntraced(function* (group): Effect.fn.Return<
      O.Option<{ readonly first: Located["segment"]; readonly parts: ReadonlyArray<LoadedPart> }>,
      PlatformError.PlatformError
    > {
      const first = A.headNonEmpty(group)
      const parts = yield* openFile({ group })
      const isOfSession =
        isNamed(first) ||
        A.some(parts, ({ bytes }) => O.exists(bytes, (given) => namesIt(new TextDecoder().decode(given))))
      return isOfSession ? O.some({ first: first.segment, parts }) : O.none()
    }),
    { concurrency: 1 }
  )
  const own = A.getSomes(opened)
  if (!A.isReadonlyArrayNonEmpty(own))
    return yield* RestoreStopped.make({ reason: "No file of that session is in the store. Nothing was written." })
  if (yield* fs.exists(to))
    return yield* RestoreStopped.make({ reason: `${to} is already there. Give a folder that does not exist yet.` })
  yield* fs.makeDirectory(to, { recursive: true, mode: 0o700 })
  return yield* Effect.forEach(
    own,
    Effect.fnUntraced(function* ({
      first,
      parts
    }): Effect.fn.Return<RestoredFile, Failure, FileSystem.FileSystem | Redactor> {
      const original = path.join(first.source.root, first.file)
      const machine = path.join(to, first.writer.machine)
      const written = path.join(machine, original)
      if (!Str.startsWith(`${machine}${path.sep}`)(written))
        return yield* RestoreStopped.make({ reason: "A stored file names a place outside its folder." })
      const { stretches, reach, ...laid } = layOut(parts)
      yield* fs.makeDirectory(path.dirname(written), { recursive: true, mode: 0o700 })
      yield* fs.writeFile(written, Bytes.concat(A.map(stretches, ({ bytes }) => bytes)), { mode: 0o600 })
      return { ...laid, written, compared: yield* compareWith({ original, laid: { ...laid, stretches, reach } }) }
    }),
    { concurrency: 1 }
  )
})
