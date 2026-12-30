/**
 * What a failure is called outside the worker. Neither word names a value, a statement or a file.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { DatabaseFailure } from "@beep/pglite/Database"

import type { RefusedBecause, UnopenedBecause } from "../Draft.schema.ts"
import { DraftUnreadable } from "./draftUnreadable.ts"

/**
 * How a request to the saved work can fail.
 *
 * @category models
 */
export type Refusal = DatabaseFailure | DraftUnreadable

/**
 * Why a request changed and read nothing. A fault in the worker itself is `Refused`.
 *
 * @category getters
 */
export const refusedBecause = (cause: Cause.Cause<Refusal>): RefusedBecause =>
  cause.pipe(
    Cause.findErrorOption,
    O.match({
      onNone: () => "Refused",
      onSome: (failure) => (DraftUnreadable.is(failure) ? "Unreadable" : failure.because)
    })
  )

const wordFor = {
  Newer: "Newer",
  Upgrade: "NotUpgraded",
  Open: "NotOpened",
  // The page's own refusal, before the database is opened, arrives as this one.
  Transaction: "NotOpened",
  ReadOnly: "NotOpened"
} satisfies Record<DatabaseFailure["during"], UnopenedBecause>

/**
 * Why the saved work did not open, or is no longer served.
 *
 * @category getters
 */
export const unopenedBecause = (cause: Cause.Cause<DatabaseFailure | S.SchemaError>): UnopenedBecause =>
  cause.pipe(
    Cause.findErrorOption,
    O.filter(DatabaseFailure.is),
    O.match({ onNone: () => "NotOpened", onSome: ({ during }) => wordFor[during] })
  )
