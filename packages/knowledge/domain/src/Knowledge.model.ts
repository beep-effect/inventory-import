/**
 * The publication histories of numbered goal steps.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"

import type { EvidenceReader } from "./WorkItem/EvidenceReader.port.ts"
import { ForgetWorkItem } from "./WorkItem/ForgetWorkItem.rewrite.ts"
import { GetPendingProposal, GetPendingProposalLive } from "./WorkItem/GetPendingProposal.query.ts"
import { GetPulse, GetPulseLive } from "./WorkItem/GetPulse.query.ts"
import { GetReviewMeasures, GetReviewMeasuresLive } from "./WorkItem/GetReviewMeasures.query.ts"
import { GetWorkItem, GetWorkItemLive } from "./WorkItem/GetWorkItem.query.ts"
import { GetWorkItemVersions, GetWorkItemVersionsLive } from "./WorkItem/GetWorkItemVersions.view.ts"
import { KnowledgeRecords } from "./WorkItem/KnowledgeRecords.view.ts"
import { ListMyProposals, ListMyProposalsLive } from "./WorkItem/ListMyProposals.query.ts"
import { ListOpenBlockers, ListOpenBlockersLive } from "./WorkItem/ListOpenBlockers.query.ts"
import { ListReviewQueue, ListReviewQueueLive } from "./WorkItem/ListReviewQueue.query.ts"
import { ObserveProbe, ObserveProbeLive } from "./WorkItem/ObserveProbe.query.ts"
import { OpenEvidence, OpenEvidenceLive } from "./WorkItem/OpenEvidence.query.ts"
import type { PlanSteps } from "./WorkItem/PlanSteps.port.ts"
import type { ProbeReader } from "./WorkItem/ProbeReader.port.ts"
import type { ProposalRows } from "./WorkItem/ProposalRows.port.ts"
import { ProposalRowsLive, ProposalRowsProjection } from "./WorkItem/ProposalRows.projection.ts"
import { ReadEvidence, ReadEvidenceLive } from "./WorkItem/ReadEvidence.query.ts"
import type { VersionRows } from "./WorkItem/VersionRows.port.ts"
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
    rewrites: [ForgetWorkItem],
    views: [KnowledgeRecords, GetWorkItemVersions],
    projections: [ProposalRowsProjection, VersionRowsProjection],
    queries: [
      GetWorkItem,
      ListMyProposals,
      ListReviewQueue,
      OpenEvidence,
      ListOpenBlockers,
      GetPulse,
      GetReviewMeasures,
      GetPendingProposal,
      ReadEvidence,
      ObserveProbe
    ]
  },
  $I.named("Knowledge", { description: "Publication histories for numbered goal steps." })
) {}

/**
 * The ports a host gives the knowledge model's handlers: the rows its two projections keep, and the sources its reads
 * open.
 *
 * **Details**
 *
 * `ProposalRows` and `VersionRows` are the projections' rows; `EvidenceReader` opens a cited pointer for
 * `OpenEvidence` and `ReadEvidence`, `PlanSteps` lists the plan steps `GetPulse` counts, and `ProbeReader` observes
 * a probe for `ObserveProbe`.
 *
 * @see {@link KnowledgeHandlers} for the handlers that ask for them
 * @category services
 */
export type KnowledgeModelPorts = ProposalRows | VersionRows | EvidenceReader | PlanSteps | ProbeReader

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
  GetPendingProposalLive,
  ReadEvidenceLive,
  ObserveProbeLive,
  GetWorkItemVersionsLive,
  ProposalRowsLive,
  VersionRowsLive
)
