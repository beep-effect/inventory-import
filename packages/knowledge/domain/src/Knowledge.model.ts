/**
 * The publication histories of numbered goal steps.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"

import { GetPulse, GetPulseLive } from "./WorkItem/GetPulse.query.ts"
import { GetReviewMeasures, GetReviewMeasuresLive } from "./WorkItem/GetReviewMeasures.query.ts"
import { GetWorkItem, GetWorkItemLive } from "./WorkItem/GetWorkItem.query.ts"
import { GetWorkItemVersions, GetWorkItemVersionsLive } from "./WorkItem/GetWorkItemVersions.view.ts"
import { ListMyProposals, ListMyProposalsLive } from "./WorkItem/ListMyProposals.query.ts"
import { ListOpenBlockers, ListOpenBlockersLive } from "./WorkItem/ListOpenBlockers.query.ts"
import { ListReviewQueue, ListReviewQueueLive } from "./WorkItem/ListReviewQueue.query.ts"
import { OpenEvidence, OpenEvidenceLive } from "./WorkItem/OpenEvidence.query.ts"
import { ProposalRowsLive, ProposalRowsProjection } from "./WorkItem/ProposalRows.projection.ts"
import { VersionRowsLive, VersionRowsProjection } from "./WorkItem/VersionRows.projection.ts"
import { WorkItem } from "./WorkItem/WorkItem.aggregate.ts"
import { $I } from "./internal/identity.ts"

/**
 * Publication histories for numbered goal steps.
 *
 * @category models
 */
export class Knowledge extends Domain.Model(
  "Knowledge",
  {
    aggregates: [WorkItem],
    views: [GetWorkItemVersions],
    projections: [ProposalRowsProjection, VersionRowsProjection],
    queries: [
      GetWorkItem,
      ListMyProposals,
      ListReviewQueue,
      OpenEvidence,
      ListOpenBlockers,
      GetPulse,
      GetReviewMeasures
    ]
  },
  $I.named("Knowledge", { description: "Publication histories for numbered goal steps." })
) {}

/**
 * Serve the queries and maintain both projections on the host's ports.
 *
 * @category layers
 */
export const KnowledgeHandlers = Layer.mergeAll(
  GetWorkItemLive,
  ListMyProposalsLive,
  ListReviewQueueLive,
  OpenEvidenceLive,
  ListOpenBlockersLive,
  GetPulseLive,
  GetReviewMeasuresLive,
  GetWorkItemVersionsLive,
  ProposalRowsLive,
  VersionRowsLive
)
