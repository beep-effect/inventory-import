/**
 * Turn an unavailable database into the shared `StorageUnavailable` refusal. A request the code encoded, or rows
 * our own tables hold, that a Schema refuses is a defect: right code rules it out. The log names the driver error's
 * tag and the storage operation. Driver messages and nested causes can include bound values.
 * decision: 2026-12-01-a-storage-failure-is-one-kernel-refusal
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Stage } from "@beep/d1/D1Error"

import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"

const storageRefused =
  (during: "Read" | "Write") =>
  (operation: string) =>
  <A, R>(
    effect: Effect.Effect<A, SqlError.SqlError | S.SchemaError | D1Error, R>
  ): Effect.Effect<A, StorageUnavailable, R> => {
    const defect = (why: string) => Effect.die(Invariant.make({ message: `${operation}: ${why}` }))
    return Effect.catchTags(effect, {
      SchemaError: () => defect("its request or the stored rows failed their own Schema"),
      SqlError: (failure) => storageUnreachable({ during, failure }),
      D1Error: (failure) =>
        D1Stage.match(failure.stage, {
          Execute: () => storageUnreachable({ during, failure }),
          Encode: () => defect(failure.message),
          Decode: () => defect(failure.message)
        })
    })
  }

/**
 * A read through `SqlSchema`: the database failing is "read"; a Schema refusing our own request or our own rows dies,
 * and so does a Drizzle select that could not be built (a `D1Error` at `encode`): right code rules both out.
 *
 * **Example** (Reporting a failed people query as a read)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { D1Error } from "@beep/d1/D1Error"
 * import { readRefused } from "./storage.ts"
 *
 * const failure = D1Error.make({ stage: "Execute", statement: 0, cause: new Error("Unavailable") })
 * const operation = Effect.fail(failure).pipe(readRefused("People.list"), Effect.flip)
 * const refusal = await Effect.runPromise(operation)
 * refusal.during // => "Read"
 * ```
 *
 * @category combinators
 */
export const readRefused = storageRefused("Read")

/**
 * A guard query run as part of a write: any SQL or D1 execution failure reports `"Write"`, so callers read that
 * nothing was saved.
 *
 * @category combinators
 */
export const preCheckWriteRefused = storageRefused("Write")

/**
 * One D1 batch, run as one transaction: its SQL failing is "write", so nothing of it was saved; a statement it could
 * not encode or rows it could not decode die.
 *
 * **Example** (Reporting a failed batch as a write)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { D1Error } from "@beep/d1/D1Error"
 * import { writeRefused } from "./storage.ts"
 *
 * const failure = D1Error.make({ stage: "Execute", statement: 0, cause: new Error("Unavailable") })
 * const operation = Effect.fail(failure).pipe(writeRefused("People.add"), Effect.flip)
 * const refusal = await Effect.runPromise(operation)
 * refusal.during // => "Write"
 * ```
 *
 * @category combinators
 */
export const writeRefused =
  (write: string) =>
  <A, R>(effect: Effect.Effect<A, D1Error, R>): Effect.Effect<A, StorageUnavailable, R> =>
    Effect.catchTag(effect, "D1Error", (failure) => {
      const defect = () => Effect.die(Invariant.make({ message: `${write}: ${failure.message}` }))
      return D1Stage.match(failure.stage, {
        Execute: () => storageUnreachable({ during: "Write", failure }),
        Encode: defect,
        Decode: defect
      })
    })

/**
 * Better Auth's session lookup, which reads the session's row: its failing is "read".
 *
 * **Example** (Reporting a failed session lookup as a read)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
 * import { sessionRefused } from "./storage.ts"
 *
 * const failure = BetterAuthError.make({ operation: "Session", cause: new Error("Unavailable") })
 * const operation = Effect.fail(failure).pipe(sessionRefused, Effect.flip)
 * const refusal = await Effect.runPromise(operation)
 * refusal.during // => "Read"
 * ```
 *
 * @category combinators
 */
export const sessionRefused = <A, R>(
  effect: Effect.Effect<A, BetterAuthError, R>
): Effect.Effect<A, StorageUnavailable, R> =>
  Effect.catchTag(effect, "BetterAuthError", (failure) => storageUnreachable({ during: "Read", failure }))
