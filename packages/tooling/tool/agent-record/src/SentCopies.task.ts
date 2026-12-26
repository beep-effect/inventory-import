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
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { clearCopy } from "./TrimRun.task.ts"

/**
 * Clear the sessions on a list from every run under `sent`, and give how many segments that removed.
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
        Effect.catch(() =>
          Effect.logWarning(
            `The copy of ${run} under ${sent} could not be cleared of erased sessions. It may still hold some.`
          ).pipe(Effect.as(0))
        )
      ),
    { concurrency: 1 }
  )
  return Num.sumAll(cleared)
})
