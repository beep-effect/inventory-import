import { it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { vi } from "vitest"

import { auditEventColumns } from "@inventory/access-web/AuditEvents"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

vi.mock("@inventory/ui/ListTable", () => ({ ListTable: () => null }))

it("finds the audit detail by its reference when there is one", () => {
  const reference = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
  const event = Activity.json.make({
    id: ActivityId.make("b1f05f3b-ea49-4b81-8800-1908e74824f9"),
    organizationId: OrganizationId.make("org_prairie"),
    actorId: MemberId.make("mem_dana"),
    actorName: DisplayName.make("Dana"),
    action: "Import failed",
    detail: "Nothing was written.",
    reference: O.none(),
    agent: O.none(),
    createdAt: DateTime.makeUnsafe("2026-11-30T10:00:00Z")
  })
  const searchValue = A.findFirst(auditEventColumns, (column) => column.id === "detail").pipe(
    O.flatMap((column) => column.value)
  )
  assertSome(
    O.map(searchValue, (read) => read(event)),
    "Nothing was written."
  )
  assertSome(
    O.map(searchValue, (read) => read(Activity.json.make({ ...event, reference: O.some(reference) }))),
    `Nothing was written. Reference ${reference}`
  )
})
