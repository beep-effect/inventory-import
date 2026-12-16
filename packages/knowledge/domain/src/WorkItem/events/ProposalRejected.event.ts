/**
 * A review or publication settled a pending claim.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"

import { $I } from "../../internal/identity.ts"
import { settle } from "../Ruling.rules.ts"
import { RejectionOrigin } from "../values/RejectionOrigin.value.ts"

/**
 * A review or publication settled a pending claim.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ProposalRejected",
  {
    proposalId: ProposalId.annotateKey({ description: "Settled proposal." }),
    origin: RejectionOrigin.annotateKey({ description: "Decision that closed this proposal." })
  },
  $I.named("ProposalRejected", { description: "A review or publication settled a pending claim." })
) {}

/**
 * Reserve the rejected identifier and drop the pending claim.
 *
 * @category combinators
 */
export const evolve = settle
