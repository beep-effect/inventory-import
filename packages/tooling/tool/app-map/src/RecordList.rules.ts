/**
 * Project the journal's chronological events onto the work left for reconciliation.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"

import { RecordList } from "./Target.schema.ts"

type Pending = typeof RecordList.entry.cases.Pending.Type
type Confirmed = typeof RecordList.entry.cases.Confirmed.Type

/** Requests without a later outcome for the same request ID.
 * @category getters
 */
export const openRequests = (list: RecordList): HashMap.HashMap<string, Pending> =>
  A.reduce(list.entries, HashMap.empty<string, Pending>(), (requests, entry) =>
    RecordList.entry.guards.Pending(entry)
      ? HashMap.set(requests, entry.requestId, entry)
      : HashMap.remove(requests, entry.requestId)
  )

/** Latest journal-confirmed version of each record still awaiting cleanup.
 * @category getters
 */
export const currentRecords = (list: RecordList): HashMap.HashMap<string, Confirmed> =>
  A.reduce(list.entries, HashMap.empty<string, Confirmed>(), (records, entry) =>
    RecordList.entry.match(entry, {
      Pending: () => records,
      Confirmed: (receipt) => HashMap.set(records, receipt.id, receipt),
      Removed: (receipt) => HashMap.remove(records, receipt.id)
    })
  )
