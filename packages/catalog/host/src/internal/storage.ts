/**
 * The catalog's database failures as the person's refusal, `StorageUnavailable` (decision of 2026-12-01, "a storage
 * failure is one kernel refusal"), as the access context says them. Reads of versioned records decode their stored
 * rows separately, so an unreadable record can fail as a read. A malformed request the code built and a count that
 * answered no row are invariant defects. The log names the driver's error type and the operation. A refusal an
 * inner read already made passes through as it was made.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Stage } from "@beep/d1/D1Error"
import * as Span from "@beep/observability/Span"

import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageStep } from "@inventory/kernel/Storage"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * What a store method's SQL can fail with, a refusal an inner method made among them.
 *
 * @category models
 */
export type StorageFailure = SqlError.SqlError | D1Error | S.SchemaError | Cause.NoSuchElementError | StorageUnavailable

/**
 * Decode stored rows separately from the query's own request encoding.
 *
 * @category combinators
 */
export const decodeStoredRows = <Row extends S.Constraint>({
  row,
  step
}: {
  readonly row: Row
  readonly step: string
}) => {
  const decode = S.decodeUnknownEffect(S.Array(row))
  return <E, R>(query: Effect.Effect<ReadonlyArray<unknown>, E, R>) =>
    Effect.flatMap(query, (rows) =>
      decode(rows).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.logWarning(`${step}: stored records could not be read`).pipe(
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
          )
        )
      )
    )
}

/** The refusal for a failed read or write, with a bounded driver diagnostic. */
const unreachable = ({
  during,
  failure
}: {
  readonly during: StorageStep
  readonly failure: SqlError.SqlError | D1Error
}) =>
  Effect.logWarning("The records could not be reached").pipe(
    Effect.annotateLogs({ "error.type": Span.errorType(failure), "app.storage.during": during }),
    Effect.andThen(Effect.fail(StorageUnavailable.make({ during })))
  )

/**
 * A store method's failures said once: its SQL failing is the refusal, "read" for a method that only reads and
 * "write" for one that writes (one D1 batch, so nothing of it was saved); a Schema refusing our own request or rows, a
 * statement D1 could not encode or rows it could not decode, and a count with no row die, naming the method.
 *
 * **Example** (Preserving an inner read refusal during a write)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { StorageUnavailable } from "@inventory/kernel/Storage"
 * import { storageRefused } from "./storage.ts"
 *
 * const read = Effect.fail(StorageUnavailable.make({ during: "Read" }))
 * const write = read.pipe(storageRefused({ step: "Imports.save", during: "Write" }))
 * const refusal = await write.pipe(Effect.flip, Effect.runPromise)
 * refusal.during
 * // => "Read"
 * ```
 *
 * @category combinators
 */
export const storageRefused =
  ({ step, during }: { readonly step: string; readonly during: StorageStep }) =>
  <A, R>(effect: Effect.Effect<A, StorageFailure, R>): Effect.Effect<A, StorageUnavailable, R> =>
    Effect.catchTags(effect, {
      SqlError: (failure) => unreachable({ during, failure }),
      D1Error: (failure) =>
        D1Stage.match(failure.stage, {
          Execute: () => unreachable({ during, failure }),
          Encode: () => Effect.die(Invariant.make({ message: `${step}: D1 could not encode a statement` })),
          Decode: () => Effect.die(Invariant.make({ message: `${step}: D1 could not decode the rows it answered` }))
        }),
      SchemaError: () =>
        Effect.die(Invariant.make({ message: `${step}: its request or the stored rows failed their own Schema` })),
      NoSuchElementError: () => Effect.die(Invariant.make({ message: `${step}: a count answered no row` }))
    })
