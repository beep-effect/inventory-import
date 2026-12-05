/**
 * A cleanup snapshot retains the last confirmed version and the unresolved intent needed for reconciliation.
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"

import { currentRecords, openRequests } from "../src/RecordList.rules.ts"
import { RecordList } from "../src/Target.schema.ts"

describe("cleanup journal snapshot", () => {
  it("keeps an older confirmed version alongside a later unconfirmed edit", () => {
    const { Confirmed, Pending, Removed } = RecordList.entry.cases
    const saved = Confirmed.make({ requestId: "second-write", operation: "edit", id: "retained", version: "v2" })
    const unknown = Pending.make({ requestId: "lost-reply", operation: "edit", ids: ["retained"] })
    const journal = RecordList.make({
      target: "fixture",
      entries: [
        Pending.make({ requestId: "first-write", operation: "create" }),
        Confirmed.make({ requestId: "first-write", operation: "create", id: "retained", version: "v1" }),
        saved,
        unknown,
        Confirmed.make({ requestId: "created", operation: "create", id: "removed", version: "v1" }),
        Pending.make({ requestId: "deleted", operation: "delete", ids: ["removed"] }),
        Removed.make({ requestId: "deleted", id: "removed" })
      ]
    })
    expect(A.fromIterable(HashMap.values(currentRecords(journal)))).toEqual([saved])
    expect(A.fromIterable(HashMap.values(openRequests(journal)))).toEqual([unknown])
  })
})
