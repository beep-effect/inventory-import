/**
 * A signature covers exactly one decision on one reviewed head.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { rulingDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"

const digestOf = (input: Parameters<typeof rulingDigest>[0]) => Result.getOrThrow(rulingDigest(input))

it("14. binds a ruling to the organization, submission, claim, head, action and command", () => {
  const context = { organizationId: OrganizationId.make("org_a"), head: Revision.make(3), commandId: "cmd-1" }
  const accept = {
    ...context,
    proposalId: ProposalId.make("p1"),
    proposalDigest: Digest.make(Str.repeat("a", 64)),
    ruling: "Accept"
  } as const
  const digest = digestOf(accept)
  // SHA-256 of the independently serialized, key-sorted acceptance payload.
  expect(digest).toBe("0defeee8798ca76bbaaff5853ad4fa190477cbdb86b78fc8264e8bff6ce94438")
  expect(digestOf({ ...accept })).toBe(digest)
  expect(digestOf({ ...accept, organizationId: OrganizationId.make("org_b") })).not.toBe(digest)
  expect(digestOf({ ...accept, proposalId: ProposalId.make("p2") })).not.toBe(digest)
  expect(digestOf({ ...accept, proposalDigest: Digest.make(Str.repeat("b", 64)) })).not.toBe(digest)
  expect(digestOf({ ...accept, head: Revision.make(4) })).not.toBe(digest)
  expect(digestOf({ ...accept, ruling: "Reject" })).toBe(
    "788e50dbaeec63119305e35312bc646712f94fa92ad9c7bf3319a6e65c4b661f"
  )
  expect(digestOf({ ...accept, commandId: "cmd-2" })).not.toBe(digest)
  const withdraw = { ...context, ruling: "Withdraw", item: WorkItemRef.make("goals/t-17#1") } as const
  expect(digestOf(withdraw)).toBe("b06605b82a08b8687a3fe26b7fe89886273513bbfca05930a4b9f547d3ff9ade")
  expect(digestOf({ ...withdraw, item: WorkItemRef.make("goals/t-17#2") })).not.toBe(digestOf(withdraw))
})
