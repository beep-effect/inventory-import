/**
 * The faults that the journey of the inventory feed puts into its own isolated D1 file, behind the site's back. Each
 * stands for something that no press in the app can bring about.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"

import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { offlineApp } from "./OfflineApp.task.ts"
import { ensure } from "./OfflineProbe.task.ts"

type Write = Effect.Success<typeof offlineApp>["write"]

/**
 * What is wrong with an entry of the change log, by the reason the relay must give for stopping at it.
 *
 * @category models
 */
export type EntryFault = Extract<Extract<RelayOutcome, { readonly kind: "Stopped" }>["reason"], "Unreadable" | "Gap">

const harm: R.ReadonlyRecord<EntryFault, string> = {
  Unreadable: "UPDATE changeLogEntry SET fields = '{}' WHERE position = ?",
  Gap: "DELETE FROM changeLogEntry WHERE position = ?"
}

/**
 * The faults of one database.
 *
 * @category constructors
 */
export const databaseFaults = (write: Write) => ({
  /** Names every change log anew, as the migration that makes them does on a replaced database. */
  renewSource: write((db) =>
    Number(db.prepare("UPDATE changeLogHead SET source = lower(hex(randomblob(16)))").run().changes)
  ).pipe(Effect.flatMap((renewed) => ensure("No change log took a new name.")(renewed > 0))),

  /** Ends every session a moment after it began. Nobody signs out, and each browser keeps its cookie. */
  endSessions: write((db) =>
    Number(
      db.prepare("UPDATE session SET expiresAt = strftime('%Y-%m-%dT%H:%M:%fZ', createdAt, '+0.001 seconds')").run()
        .changes
    )
  ).pipe(Effect.flatMap((ended) => ensure("No session was there to end.")(ended > 0))),

  /** Spoils or removes the one waiting entry that stores an item at `cost`. `mend` puts it back as it was. */
  harmEntry: Effect.fnUntraced(function* ({
    cost,
    fault
  }: {
    readonly cost: string
    readonly fault: EntryFault
  }): Effect.fn.Return<{ readonly mend: Effect.Effect<void, StepThrew> }, JourneyFailed | StepThrew> {
    const found = yield* write((db) => {
      const entries = db
        .prepare(
          "SELECT position, organizationId, previousPosition, kind, fields, sku FROM changeLogEntry WHERE fields LIKE ?"
        )
        .all(`%"unitCost":"${cost}"%`)
      for (const { position = null } of entries) db.prepare(harm[fault]).run(position)
      return entries
    })
    yield* ensure("The drill did not harm exactly one entry of the change log.")(found.length === 1)
    const entry = O.match(A.head(found), { onNone: () => [], onSome: R.values })
    const mend = write((db) =>
      db
        .prepare(
          "INSERT OR REPLACE INTO changeLogEntry (position, organizationId, previousPosition, kind, fields, sku) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .run(...entry)
    ).pipe(Effect.asVoid)
    return { mend }
  })
})
