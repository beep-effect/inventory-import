/**
 * A sender submitted a supported claim.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { Proposal } from "../values/Proposal.value.ts"

/**
 * A sender submitted a supported claim.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ProposalSubmitted",
  {
    organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
    proposal: Proposal.annotateKey({ description: "Claim with its computed digest." })
  },
  $I.named("ProposalSubmitted", { description: "A sender submitted a supported claim." })
) {}
