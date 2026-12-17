/**
 * Hosts the knowledge model's member and server APIs behind the Worker's session: one `WorkItem` instance for each
 * goal step, its receipts kept as long as every other model's on the Worker's one platform. The deployed Worker writes
 * `VersionRows` and `ProposalRows` through the D1 adapters and reads its evidence, probes and plans from GitHub when it
 * is given a token, and tests supply the stores' twins in memory.
 *
 * **Details**
 *
 * decision: 2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import type { D1 } from "@beep/d1/D1"

import { Invariant } from "@inventory/kernel/Invariant"
import type { KnowledgeModelPorts } from "@inventory/knowledge-domain/Knowledge.model"
import { Knowledge, KnowledgeHandlers } from "@inventory/knowledge-domain/Knowledge.model"
import type { EvidenceReaderShape } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import type { PlanStepsShape } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"
import { PlanSteps } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"
import type { ProbeReaderShape } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { EvidenceReaderGitHub } from "@inventory/knowledge-host/EvidenceReaderGitHub"
import { knowledgeGitHubSettings } from "@inventory/knowledge-host/KnowledgeGitHub"
import { PlanStepsGitHub } from "@inventory/knowledge-host/PlanStepsGitHub"
import { ProbeReaderGitHub } from "@inventory/knowledge-host/ProbeReaderGitHub"
import { ProposalRowsD1 } from "@inventory/knowledge-host/ProposalRowsD1"
import { VersionRowsD1 } from "@inventory/knowledge-host/VersionRowsD1"

/**
 * How the Worker hosts the knowledge model, apart from its handlers.
 *
 * **Details**
 *
 * - `legacyData: false`: the knowledge model starts without an earlier Durable Object class to adopt.
 * - `telemetry`: no span for each event a view applies, as the catalog's and the access model's. Commands, decisions
 *   and reads are traced all the same.
 *
 * @category constants
 */
export const knowledgeLayerOptions = {
  legacyData: false,
  telemetry: { views: false }
} as const

/**
 * The knowledge model hosted, on the platform provided to it, with its handlers on the ports a host gives
 * (`KnowledgeModelPorts`: `ProposalRows`, `VersionRows`, `EvidenceReader`, `PlanSteps` and `ProbeReader`).
 *
 * **Details**
 *
 * The platform is the one every model of the Worker shares, so the knowledge model keeps its receipts for as long as
 * that platform keeps every model's (`Retention.data.ts`): a command sent again under its id, however late, returns
 * its first receipt.
 *
 * @category layers
 */
export const KnowledgeHosted = Knowledge.layer(KnowledgeHandlers, knowledgeLayerOptions)

/**
 * The sources the knowledge model's reads open, on a Worker given no GitHub token: `OpenEvidence`, `ReadEvidence` and
 * `GetPulse` die with the reason, `ObserveProbe` observes nothing, and the rest of the model answers.
 *
 * **Details**
 *
 * Opening a cited pointer reads git, GitHub and the agent record, and listing plan steps reads the goals' plans. A
 * Worker given no token has no reader of either, so each says so as a defect rather than answer that nothing was
 * found. A probe it cannot observe is answered with no observation, which the routes refuse as unread: that is the
 * truth, not a guess.
 *
 * @category layers
 */
export const KnowledgeSourcesUnread: Layer.Layer<EvidenceReader | PlanSteps | ProbeReader> = Layer.mergeAll(
  Layer.sync(EvidenceReader, () => {
    const open: EvidenceReaderShape["open"] = Effect.fn("EvidenceReader.open")(() =>
      Effect.die(Invariant.make({ message: "EvidenceReader.open: the model Worker reads no cited source" }))
    )
    return EvidenceReader.of({ open })
  }),
  Layer.sync(PlanSteps, () => {
    const list: PlanStepsShape["list"] = Effect.fn("PlanSteps.list")(() =>
      Effect.die(Invariant.make({ message: "PlanSteps.list: the model Worker reads no goal plan" }))
    )
    return PlanSteps.of({ list })
  }),
  Layer.sync(ProbeReader, () => {
    const observe: ProbeReaderShape["observe"] = Effect.fn("ProbeReader.observe")(() => Effect.succeedNone)
    return ProbeReader.of({ observe })
  })
)

/**
 * The sources the knowledge model's reads open, read from GitHub: the cited excerpts, the goals' plans and the probes,
 * from the repository, branch and organization the Worker's settings name (`knowledgeGitHubSource`).
 *
 * @category layers
 */
export const KnowledgeSourcesGitHub: Layer.Layer<
  EvidenceReader | PlanSteps | ProbeReader,
  Config.ConfigError,
  HttpClient.HttpClient
> = Layer.mergeAll(EvidenceReaderGitHub, PlanStepsGitHub, ProbeReaderGitHub)

/**
 * The sources the knowledge model's reads open, from the Worker's own settings, sent with `fetch`: GitHub where the
 * Worker is given its repository (`KNOWLEDGE_GITHUB_OWNER`), and `KnowledgeSourcesUnread` where it is not.
 *
 * **Details**
 *
 * The stack binds the repository only on the deployed Worker, and only with the token and the organization, so a
 * Worker given no repository reads nothing, as a preview or local development does, and the rest of the model
 * answers. Once the repository is given, the other settings must read: a missing organization or a bad owner is a
 * defect of the deployment, not a refusal a read could answer, so the Worker fails at start.
 *
 * **Gotchas**
 *
 * The deploy plans the Worker in its own process, whose environment holds the token and the organization the stack
 * reads but never the repository. Choosing by the token there read the rest from that environment and failed the
 * plan.
 *
 * @see {@link KnowledgeSourcesGitHub} for what it reads once given its repository
 * @category layers
 */
export const KnowledgeSourcesFromSettings: Layer.Layer<EvidenceReader | PlanSteps | ProbeReader> = Layer.unwrap(
  Effect.gen(function* () {
    const repository = yield* Config.option(Config.String(knowledgeGitHubSettings.owner))
    return O.match(repository, {
      onNone: (): Layer.Layer<EvidenceReader | PlanSteps | ProbeReader, Config.ConfigError, HttpClient.HttpClient> =>
        KnowledgeSourcesUnread,
      onSome: () => KnowledgeSourcesGitHub
    })
  })
).pipe(Layer.provide(FetchHttpClient.layer), Layer.orDie)

/**
 * The knowledge model's stores on D1: where `VersionRows` and `ProposalRows` write and their queries read
 * (`VersionRowsD1` in `knowledgeRow`, `ProposalRowsD1` in `knowledgeRow` and `knowledgeProposalRow`, each row under its
 * organization), with `KnowledgeSourcesFromSettings` for the sources, on whatever D1 client the context holds.
 *
 * @category layers
 */
export const KnowledgeStoresD1: Layer.Layer<KnowledgeModelPorts, never, D1 | D1Client.D1Client> = Layer.mergeAll(
  VersionRowsD1,
  ProposalRowsD1,
  KnowledgeSourcesFromSettings
)
