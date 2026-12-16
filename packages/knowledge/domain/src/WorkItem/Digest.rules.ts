/**
 * Digests for proposed claims and the decisions a reviewer signs.
 *
 * @packageDocumentation
 */

import * as F from "effect/Function"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import type { Proposal } from "./values/Proposal.value.ts"

type Ruling = {
  readonly organizationId: OrganizationId
  readonly head: Revision
  readonly commandId: string
} & (
  | { readonly ruling: "Accept" | "Reject"; readonly proposalDigest: Digest }
  | { readonly ruling: "Withdraw"; readonly item: WorkItemRef }
)

/**
 * Identify the supported claim independently of review notes and observations.
 *
 * @category hashing
 */
export const proposalDigest = (_proposal: Proposal): Digest => F.hole<Digest>()

/**
 * Bind a decision to the organization, reviewed head and command.
 *
 * @category hashing
 */
export const rulingDigest = (_ruling: Ruling): Digest => F.hole<Digest>()
