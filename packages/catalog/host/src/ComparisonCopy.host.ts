/**
 * The copy of the inventory in a Node process: its adapters over one PostgreSQL database, and the pass that keeps it
 * up to date.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import type * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { Postgres } from "@beep/postgres/Postgres"
import type { PostgresFailure } from "@beep/postgres/PostgresError"

import type { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import type { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { relayAll } from "@inventory/catalog-domain/Comparison/Relay.rules"
import type { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import type { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ComparisonCopyPostgres } from "./internal/comparisonCopy.ts"
import { comparisonLedger, comparisonMigrations } from "./internal/comparisonMigrations.ts"
import { ReconciliationLive } from "./internal/reconciliation.ts"
import { ShapeScopePostgres } from "./internal/shapeScope.ts"

/**
 * The copy, its check and the scope a member reads, on the database at `url`. Its tables are brought up to date before
 * anything is served.
 *
 * @category layers
 */
export const ComparisonCopyLive = (
  url: Redacted.Redacted<string>
): Layer.Layer<ComparisonCopy | Reconciliation | ShapeScope, PostgresFailure, ChangeLog | Digest.Digest> =>
  Layer.merge(ReconciliationLive, ShapeScopePostgres).pipe(
    Layer.provideMerge(ComparisonCopyPostgres),
    Layer.provide(Postgres.layer({ url, ledger: comparisonLedger, migrations: comparisonMigrations }))
  )

/**
 * Brings the copy's tables up to date in the database at `url`, and copies nothing.
 *
 * @category programs
 */
export const comparisonTables = (url: Redacted.Redacted<string>): Effect.Effect<void, PostgresFailure> =>
  Postgres.layer({ url, ledger: comparisonLedger, migrations: comparisonMigrations }).pipe(
    Layer.build,
    Effect.scoped,
    Effect.asVoid
  )

/**
 * The build a member may read, from a database that the relay keeps. A role that may only read the rows is enough.
 *
 * @category layers
 */
export const ShapeScopeLive = (url: Redacted.Redacted<string>): Layer.Layer<ShapeScope> =>
  ShapeScopePostgres.pipe(Layer.provide(Postgres.existing(url)))

/** Four more tries, over 15 seconds. */
const lostStorage = Schedule.max([Schedule.exponential("1 second"), Schedule.recurs(4)])

/** Few enough for one PostgreSQL statement, enough that an inventory takes few reads. */
const pages = { take: 500 }

/**
 * One pass over every organization, tried again from its start when either database cannot be reached
 *
 * **Details**
 *
 * A pass that was cut off left nothing half done, so the next try takes up where the copy stands. After the last try
 * the failure is the caller's. The log says how many organizations ended each way, and names none.
 *
 * @category programs
 */
export const relayPass = Effect.fn("Comparison.relayPass")(function* (): Effect.fn.Return<
  ReadonlyArray<RelayOutcome>,
  StorageUnavailable,
  ChangeLog | ComparisonCopy | Reconciliation | SecureRandom.SecureRandom
> {
  const outcomes = yield* relayAll(pages).pipe(Effect.retry(lostStorage))
  const stopped = A.countBy(outcomes, ({ kind }) => kind === "Stopped")
  yield* Effect.logInfo("The copy of the inventory was relayed").pipe(
    Effect.annotateLogs({ "app.copy.organizations": outcomes.length, "app.copy.stopped": stopped })
  )
  return outcomes
})
