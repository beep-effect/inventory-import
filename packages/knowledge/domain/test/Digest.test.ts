/**
 * A signature covers exactly one decision on one reviewed head.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Str from "effect/String"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { rulingDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"

it("14. binds a ruling to the organization, claim, head, action and command", () => {
  const context = { organizationId: OrganizationId.make("org_a"), head: Revision.make(3), commandId: "cmd-1" }
  const accept = { ...context, proposalDigest: Digest.make(Str.repeat("a", 64)), ruling: "Accept" } as const
  const digest = rulingDigest(accept)
  expect(digest).toMatch(/^[0-9a-f]{64}$/)
  expect(rulingDigest({ ...accept })).toBe(digest)
  expect(rulingDigest({ ...accept, organizationId: OrganizationId.make("org_b") })).not.toBe(digest)
  expect(rulingDigest({ ...accept, proposalDigest: Digest.make(Str.repeat("b", 64)) })).not.toBe(digest)
  expect(rulingDigest({ ...accept, head: Revision.make(4) })).not.toBe(digest)
  expect(rulingDigest({ ...accept, ruling: "Reject" })).not.toBe(digest)
  expect(rulingDigest({ ...accept, commandId: "cmd-2" })).not.toBe(digest)
  const withdraw = { ...context, ruling: "Withdraw", item: WorkItemRef.make("goals/t-17#1") } as const
  expect(rulingDigest(withdraw)).not.toBe(digest)
  expect(rulingDigest({ ...withdraw, item: WorkItemRef.make("goals/t-17#2") })).not.toBe(rulingDigest(withdraw))
})
