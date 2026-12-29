/**
 * What the prebuilt hook file does with a payload. It can say only that there is nothing to do, and only when its
 * sources are the ones it was built from: anything else ends with another status, and the launcher then runs the full
 * command on the same payload. The one thing not to break: a refusal or a redaction never comes from here, so no
 * fault of this file can lose one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { $I } from "../../internal/identity.ts"
import { bashMayRefuse } from "./Hook.rules.ts"
import { QuickHook, QuickRecord, QuickStamp } from "./Quick.schema.ts"
import { redactedAnswer } from "./Redact.rules.ts"

/** What stands before the stamp on the last line of a built file: a comment, to JavaScript. */
const stampMark = "\n//! "

/**
 * The file's one answer: exit with 40, a status no crash, missing file or shell gives
 *
 * @see {@link NothingToDo.Encoded} for the `_tag` field
 * @category errors
 */
export class NothingToDo extends S.TaggedError<NothingToDo, { readonly brand: unique symbol }>($I.id("NothingToDo"))(
  "NothingToDo",
  {},
  { description: "The file's one answer: exit with 40, a status no crash, missing file or shell gives" }
) {
  override readonly [Runtime.errorExitCode] = 40
}

export declare namespace NothingToDo {
  /**
   * The encoded form accepted by the `NothingToDo` schema.
   *
   * @see {@link NothingToDo} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NothingToDo"
  }
}

/**
 * The digest of some files' paths and bytes, in the order given. The build stamps it and the built file compares it.
 *
 * @category programs
 */
export const digestOf = Effect.fn("Quick.digestOf")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Digest.Digest> {
  const fs = yield* FileSystem.FileSystem
  const digest = yield* Digest.Digest
  const texts = yield* Effect.forEach(files, (file) => fs.readFileString(file), { concurrency: "unbounded" })
  const named = A.zipWith(files, texts, (file, text) => `${file}\0${text.length}\0${text}`)
  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(A.join(named, "")))
})

/**
 * A bundle with its stamp as the last line, so a file cut short has none.
 *
 * @category programs
 */
export const stamped = (input: {
  readonly bundle: string
  readonly stamp: QuickStamp
}): Effect.Effect<string, S.SchemaError> =>
  Effect.map(QuickStamp.FromJson.encodeEffect(input.stamp), (text) => `${input.bundle}${stampMark}${text}`)

/** The stamp on the last line of a built file; fails when the line is missing, cut short or altered. */
const stampOf = Effect.fn("Quick.stampOf")(function* (
  file: string
): Effect.fn.Return<QuickStamp, S.SchemaError | PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(file)
  const mark = O.getOrElse(Str.lastIndexOf(stampMark)(text), () => text.length)
  return yield* QuickStamp.FromJson.decodeEffect(Str.slice(mark + stampMark.length)(text))
})

/**
 * Whether a built file still matches its sources. A file that is missing or carries no whole stamp does not.
 *
 * @category programs
 */
export const isCurrent = Effect.fn("Quick.isCurrent")(function* (
  file: string
): Effect.fn.Return<boolean, never, FileSystem.FileSystem | Digest.Digest> {
  return yield* stampOf(file).pipe(
    Effect.flatMap((stamp) => Effect.map(digestOf(stamp.inputs), (digest) => digest === stamp.digest)),
    Effect.orElseSucceed(() => false)
  )
})

/** Whether the full command would say nothing about this payload. */
const quiet = QuickHook.match({
  bash: () => (payload: string) => Effect.succeed(!bashMayRefuse(payload)),
  redact: () => (payload: string) => Effect.map(redactedAnswer(payload), O.isNone)
})

/**
 * Judges the payload on standard input for one hook and records the answer beside the built file. Fails with
 * `NothingToDo` when there is nothing to do, and ends in any other way when the full command must run.
 *
 * @category programs
 */
export const quickHook = Effect.fn("Quick.quickHook")(function* (input: {
  readonly file: string
  readonly hook: unknown
  readonly elapsed: () => number
}): Effect.fn.Return<
  void,
  NothingToDo | S.SchemaError | PlatformError.PlatformError,
  FileSystem.FileSystem | Digest.Digest
> {
  const fs = yield* FileSystem.FileSystem
  const hook = yield* QuickHook.decodeUnknownEffect(input.hook)
  const stamp = yield* stampOf(input.file)
  const digest = yield* digestOf(stamp.inputs)
  const payload = yield* fs.readFileString("/dev/stdin")
  const nothing = Str.isNonEmpty(payload) && digest === stamp.digest && (yield* quiet(hook)(payload))
  const at = yield* DateTime.now
  const line = yield* QuickRecord.FromJson.encodeEffect(
    QuickRecord.make({
      v: 1,
      at,
      hook,
      build: stamp.digest,
      outcome: nothing ? "NothingToDo" : "HandedOver",
      ms: input.elapsed()
    })
  )
  yield* fs
    .writeFileString(Str.replace(/\.js$/, ".ndjson")(input.file), `${line}\n`, { flag: "a" })
    .pipe(Effect.ignore({ log: "Debug", message: "A line of the hook record was not written." }))
  if (nothing) return yield* NothingToDo.make({})
})
