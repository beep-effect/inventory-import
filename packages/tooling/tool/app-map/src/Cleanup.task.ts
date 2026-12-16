/**
 * Compare one live record to the owner's journal before requesting a version-conditional deletion.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Decision, refuse } from "./Guard.rules.ts"
import { RecordJournal, RecordJournalError } from "./RecordJournal.service.ts"
import { currentRecords, openRequests } from "./RecordList.rules.ts"
import type { RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

class LiveRecord extends S.Opaque<LiveRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "ID returned by the target's record read" })),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "Current full name returned by the target" })),
    version: S.NonEmptyString.pipe(S.annotateKey({ description: "Current concurrency token returned by the target" }))
  }).pipe($I.annotate("LiveRecord", { description: "The record and version the target holds now" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(LiveRecord)
}
declare namespace LiveRecord {
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly version: string
  }
}

interface JournaledRecord {
  readonly records: RecordList
  readonly record: RecordList.Confirmed
}

interface CleanupRecord<E, R> {
  readonly target: Target
  readonly id: string
  readonly requestId: string
  readonly operation: string
  readonly action: Extract<Target["rules"][number]["action"], { readonly _tag: "Delete" }>
  readonly prepareRead: (input: JournaledRecord) => {
    readonly decision: Decision
    readonly read: Effect.Effect<unknown, E, R>
  }
  readonly prepareConditionalDelete: (input: JournaledRecord) => {
    readonly decision: Decision
    readonly send: Effect.Effect<void, E, R>
  }
}

/**
 * The journal's current receipt for a record and the target's prefix, once the journal belongs to the target, the
 * target names a prefix and no request is open.
 */
const journaledFor = Effect.fnUntraced(function* (input: {
  readonly records: RecordList
  readonly target: Target
  readonly id: string
}): Effect.fn.Return<{ readonly prefix: string; readonly record: RecordList.Confirmed }, RecordJournalError> {
  const { records, target, id } = input
  const prefix = target.prefix
  if (records.target !== target.id || prefix === undefined || !HashMap.isEmpty(openRequests(records)))
    return yield* RecordJournalError.make({
      message: "Cleanup requires a matching target, prefix and reconciled journal"
    })
  const receipt = HashMap.get(currentRecords(records), id)
  if (O.isNone(receipt)) return yield* RecordJournalError.make({ message: "Record has no current journal receipt" })
  return { prefix, record: receipt.value }
})

/**
 * What the target's read says of the journaled record: changed in name or version, or the same record the journal
 * holds. A read that names no live record, or another record, fails.
 */
const liveAgainst = Effect.fnUntraced(function* (input: {
  readonly read: unknown
  readonly record: RecordList.Confirmed
  readonly prefix: string
}): Effect.fn.Return<"name-changed" | "version-changed" | "unchanged", RecordJournalError> {
  const { read, record, prefix } = input
  const live = yield* LiveRecord.decodeUnknownEffect(read).pipe(
    Effect.mapError(() => RecordJournalError.make({ message: "The read did not establish a live record and version" }))
  )
  if (live.id !== record.id)
    return yield* RecordJournalError.make({ message: "The target returned a different record" })
  if (!Str.startsWith(live.name, prefix)) return "name-changed"
  if (live.version !== record.version) return "version-changed"
  return "unchanged"
})

/**
 * Clean one listed record within the target's exclusive, paced session.
 *
 * **Details**
 *
 * The read adapter checks the target's record type and scope before projecting id, name and version.
 * The delete adapter guards the exact request containing the supplied journal version and must use a server
 * operation that atomically enforces it. Its send succeeds only on a confirmed deletion. An uncertain reply
 * or a server-side conflict leaves the durable intent available for reconciliation.
 *
 * @category programs
 */
export const cleanupRecord = Effect.fn("Map.cleanupRecord")(function* <E, R>(
  input: CleanupRecord<E, R>
): Effect.fn.Return<"removed" | "name-changed" | "version-changed", RecordJournalError | E, RecordJournal | R> {
  const journal = yield* RecordJournal
  const records = yield* journal.read
  const { prefix, record } = yield* journaledFor({ records, target: input.target, id: input.id })
  const prepared = input.prepareRead({ records, record })
  if (!Decision.guards.Pass(prepared.decision))
    return yield* RecordJournalError.make({
      message: "The guard withheld the cleanup read",
      decision: prepared.decision
    })
  const read = yield* prepared.read
  const compared = yield* liveAgainst({ read, record, prefix })
  if (compared !== "unchanged") return compared
  yield* journal.write({
    requestId: input.requestId,
    operation: input.operation,
    action: input.action,
    ids: [record.id],
    prepare: ({ records: latest }) => {
      // The journal may have advanced while the guarded read was in flight.
      const current = HashMap.get(currentRecords(latest), record.id)
      if (O.isNone(current) || current.value.requestId !== record.requestId || !HashMap.isEmpty(openRequests(latest)))
        return { decision: refuse("The journal changed during cleanup"), send: Effect.void }
      const removal = input.prepareConditionalDelete({ records: latest, record })
      return { decision: removal.decision, send: removal.send.pipe(Effect.as([{ id: record.id }])) }
    }
  })
  return "removed"
})
