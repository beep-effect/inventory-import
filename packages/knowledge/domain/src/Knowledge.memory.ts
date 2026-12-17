/**
 * Host the knowledge model with isolated stores and scripted source observations.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import type { KnowledgeModelPorts } from "./Knowledge.model.ts"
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

/**
 * The knowledge model's ports in memory, with no evidence to open, no plan steps and no probe to observe: what a host gives the model's
 * handlers where nothing reads a source.
 *
 * **When to use**
 *
 * A test that hosts every model of the model Worker, and the site's models in its own memory, which no page of the
 * knowledge model reaches.
 *
 * **Gotchas**
 *
 * Each build starts with no rows. `OpenEvidence` and `ReadEvidence` find no pointer, `GetPulse` counts no plan step,
 * and `ObserveProbe` observes nothing.
 *
 * @see {@link knowledgeMemory} for the handlers over twins with fixtures
 * @category layers
 */
export const KnowledgeModelStoresMemory: Layer.Layer<KnowledgeModelPorts> = Layer.mergeAll(
  EvidenceReaderMemory([]),
  PlanStepsMemory([]),
  ProbeReaderMemory([]),
  ProposalRowsMemory,
  VersionRowsMemory
)
