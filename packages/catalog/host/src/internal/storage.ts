/**
 * The catalog's database failures as the person's refusal, `StorageUnavailable` (decision of 2026-12-01, "a storage
 * failure is one kernel refusal"), as the access context says them. Only the database failing is a refusal. A request
 * the code encoded, or rows our own tables hold, that a Schema refuses, and a count that answered no row, are defects:
 * right code rules them out. The log names the driver error's tag and the operation. A refusal an inner read
 * already made passes through as it was made.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Stage } from "@beep/d1/D1Error"
import * as Span from "@beep/observability/Span"

import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageStep } from "@inventory/kernel/Storage"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/** What a store method's SQL can fail with, a refusal an inner method made among them. */
export type StorageFailure = SqlError.SqlError | D1Error | S.SchemaError | Cause.NoSuchElementError | StorageUnavailable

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
 * @example }, storageRefused({ step: "Imports.listOpen", during: "read" }))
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
