/**
 * Proposals and their review outcomes by work item.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import type * as HashMap from "effect/HashMap"
import type * as O from "effect/Option"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import type { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import type { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../internal/identity.ts"
import type { RowStore } from "./RowStore.port.ts"
import type { Proposal } from "./values/Proposal.value.ts"

/**
 * One proposal and the ruling that settled it, if any.
 *
 * @category models
 */
export interface ReviewRow {
  readonly proposal: Proposal
  readonly status: ProposalStatus
  readonly returnReason: O.Option<ReturnReason>
  readonly settledAt: O.Option<DateTime.Utc>
  readonly ruling: O.Option<{ readonly openedAt: DateTime.Utc; readonly at: DateTime.Utc }>
}

/**
 * All review rows of one organization and step.
 *
 * @category models
 */
export interface ReviewStream {
  readonly organizationId: OrganizationId
  readonly head: Revision
  readonly withdrawnAt: O.Option<DateTime.Utc>
  readonly proposals: HashMap.HashMap<ProposalId, ReviewRow>
}

/**
 * Proposals and their review outcomes by work item.
 *
 * @category services
 */
export interface ProposalRowsShape extends RowStore<ReviewStream> {}

/**
 * Proposals and their review outcomes by work item.
 *
 * @category services
 */
export class ProposalRows extends Context.Service<ProposalRows, ProposalRowsShape>()($I.id("ProposalRows")) {}
