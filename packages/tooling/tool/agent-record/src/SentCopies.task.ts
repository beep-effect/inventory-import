/**
 * Take erased sessions out of the copies that a machine keeps of what it sent. A copy that cannot be cleared is named
 * and passed, since it must not hold back what is still to be sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import type { ClearedCopy } from "./TrimRun.task.ts"
import { clearCopy } from "./TrimRun.task.ts"

/** Say what a clearing had to leave in the copy of one run. */
const sayLeft = ({
  copy,
  cleared
}: {
  readonly copy: string
  readonly cleared: Pick<ClearedCopy, "left" | "unfinished">
}): Effect.Effect<void> =>
  Effect.forEach(
    A.getSomes([
      O.as(cleared.left, `The copy of ${copy} could not be cleared of erased sessions. It may still hold some.`),
      O.as(
        cleared.unfinished,
        `The receipts or the manifest of the copy of ${copy} could not be rewritten and may still name erased sessions.`
      )
    ]),
    (words: string) => Effect.logWarning(words),
    { concurrency: 1, discard: true }
  )

/**
 * Clear the sessions on a list from every run under `sent`, and give how many segments that removed.
 *
 * **Details**
 *
 * The count includes what a run lost before its clearing stopped.
 *
 * @category programs
 */
export const clearSent = Effect.fn("agents.clearSent")(function* (input: {
  readonly data: string
  readonly refused: Pick<RefusedSessions, "entries">
}): Effect.fn.Return<number, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, refused } = input
  if (A.isReadonlyArrayEmpty(refused.entries)) return 0
  const sent = path.join(data, "sent")
  const runs = yield* fs
    .readDirectory(sent)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  const cleared = yield* Effect.forEach(
    runs,
    (run) =>
      clearCopy({ dir: path.join(sent, run), staging: data, refused }).pipe(
        Effect.catch((failure) => Effect.succeed({ removed: 0, left: O.some(failure), unfinished: O.none() })),
        Effect.tap((cleared) => sayLeft({ copy: `${run} under ${sent}`, cleared })),
        Effect.map(({ removed }) => removed)
      ),
    { concurrency: 1 }
  )
  return Num.sumAll(cleared)
})
