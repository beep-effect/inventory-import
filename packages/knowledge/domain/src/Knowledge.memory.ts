/**
 * Host the knowledge model with isolated stores and scripted source observations.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { KnowledgeHandlers } from "./Knowledge.model.ts"
import { EvidenceReaderMemory } from "./WorkItem/EvidenceReader.memory.ts"
import { PlanStepsMemory } from "./WorkItem/PlanSteps.memory.ts"
import { ProbeReaderMemory } from "./WorkItem/ProbeReader.memory.ts"
import { ProposalRowsMemory } from "./WorkItem/ProposalRows.memory.ts"
import { VersionRowsMemory } from "./WorkItem/VersionRows.memory.ts"

/**
 * Configure a fresh set of projection rows and source fixtures.
 *
 * @category layers
 */
export const knowledgeMemory = (fixtures: {
  readonly evidence: Parameters<typeof EvidenceReaderMemory>[0]
  readonly steps: Parameters<typeof PlanStepsMemory>[0]
  readonly probes: Parameters<typeof ProbeReaderMemory>[0]
}) =>
  KnowledgeHandlers.pipe(
    Layer.provide(
      Layer.mergeAll(
        EvidenceReaderMemory(fixtures.evidence),
        PlanStepsMemory(fixtures.steps),
        ProbeReaderMemory(fixtures.probes),
        ProposalRowsMemory,
        VersionRowsMemory
      )
    )
  )
