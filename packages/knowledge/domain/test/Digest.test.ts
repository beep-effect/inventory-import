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
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { rulingDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"

const digestOf = (input: Parameters<typeof rulingDigest>[0]) => Result.getOrThrow(rulingDigest(input))

it("14. binds a ruling to the organization, claim, head, action and command", () => {
  const context = { organizationId: OrganizationId.make("org_a"), head: Revision.make(3), commandId: "cmd-1" }
  const accept = { ...context, proposalDigest: Digest.make(Str.repeat("a", 64)), ruling: "Accept" } as const
  const digest = digestOf(accept)
  // SHA-256 of the independently serialized, key-sorted acceptance payload.
  expect(digest).toBe("e3dff3ab9a24f78c01ce982c736f3ee63777896c4e72f1715b84547982d4f514")
  expect(digestOf({ ...accept })).toBe(digest)
  expect(digestOf({ ...accept, organizationId: OrganizationId.make("org_b") })).not.toBe(digest)
  expect(digestOf({ ...accept, proposalDigest: Digest.make(Str.repeat("b", 64)) })).not.toBe(digest)
  expect(digestOf({ ...accept, head: Revision.make(4) })).not.toBe(digest)
  expect(digestOf({ ...accept, ruling: "Reject" })).not.toBe(digest)
  expect(digestOf({ ...accept, commandId: "cmd-2" })).not.toBe(digest)
  const withdraw = { ...context, ruling: "Withdraw", item: WorkItemRef.make("goals/t-17#1") } as const
  expect(digestOf(withdraw)).not.toBe(digest)
  expect(digestOf({ ...withdraw, item: WorkItemRef.make("goals/t-17#2") })).not.toBe(digestOf(withdraw))
})
