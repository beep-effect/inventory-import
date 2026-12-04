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
import * as Span from "@beep/observability/Span"

import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/** The refusal for a failed read or write, with a bounded driver diagnostic. */
const unreachable = ({
  during,
  failure
}: {
  readonly during: StorageUnavailable["during"]
  readonly failure: SqlError.SqlError | D1Error | BetterAuthError
}) =>
  Effect.logWarning("The records could not be reached").pipe(
    Effect.annotateLogs({ "error.type": Span.errorType(failure), "app.storage.during": during }),
    Effect.andThen(Effect.fail(StorageUnavailable.make({ during })))
  )

/**
 * A read through `SqlSchema`: the database failing is "read"; a Schema refusing our own request or our own rows dies,
 * and so does a Drizzle select that could not be built (a `D1Error` at `encode`): right code rules both out.
 *
 * @example findAll(organization).pipe(readRefused("People.list"))
 *
 * @category combinators
 */
export const readRefused =
  (query: string) =>
  <A, R>(
    effect: Effect.Effect<A, SqlError.SqlError | S.SchemaError | D1Error, R>
  ): Effect.Effect<A, StorageUnavailable, R> => {
    const defect = (why: string) => Effect.die(Invariant.make({ message: `${query}: ${why}` }))
    return Effect.catchTags(effect, {
      SchemaError: () => defect("its request or the stored rows failed their own Schema"),
      SqlError: (failure) => unreachable({ during: "Read", failure }),
      D1Error: (failure) =>
        D1Stage.match(failure.stage, {
          Execute: () => unreachable({ during: "Read", failure }),
          Encode: () => defect(failure.message),
          Decode: () => defect(failure.message)
        })
    })
  }

/**
 * One D1 batch, run as one transaction: its SQL failing is "write", so nothing of it was saved; a statement it could
 * not encode or rows it could not decode die.
 *
 * @example batch([insert, line]).pipe(writeRefused("People.add"))
 *
 * @category combinators
 */
export const writeRefused =
  (write: string) =>
  <A, R>(effect: Effect.Effect<A, D1Error, R>): Effect.Effect<A, StorageUnavailable, R> =>
    Effect.catchTag(effect, "D1Error", (failure) => {
      const defect = () => Effect.die(Invariant.make({ message: `${write}: ${failure.message}` }))
      return D1Stage.match(failure.stage, {
        Execute: () => unreachable({ during: "Write", failure }),
        Encode: defect,
        Decode: defect
      })
    })

/**
 * Better Auth's session lookup, which reads the session's row: its failing is "read".
 *
 * @example auth.session(headers).pipe(sessionRefused)
 *
 * @category combinators
 */
export const sessionRefused = <A, R>(
  effect: Effect.Effect<A, BetterAuthError, R>
): Effect.Effect<A, StorageUnavailable, R> =>
  Effect.catchTag(effect, "BetterAuthError", (failure) => unreachable({ during: "Read", failure }))
