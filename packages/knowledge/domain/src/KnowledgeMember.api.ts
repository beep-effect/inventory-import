/**
 * Reads available to members through the session boundary.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Knowledge } from "./Knowledge.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * Reads available to members through the session boundary.
 *
 * @category models
 */
export class KnowledgeMember extends Domain.Api(
  "KnowledgeMember",
  {
    model: Knowledge,
    commands: [],
    streams: [],
    views: ["GetWorkItemVersions"],
    queries: [
      "GetWorkItem",
      "ListMyProposals",
      "ListReviewQueue",
      "OpenEvidence",
      "ListOpenBlockers",
      "GetPulse",
      "GetReviewMeasures",
      "GetPendingProposal"
    ]
  },
  $I.named("KnowledgeMember", { description: "Reads available to members through the session boundary." })
) {}
