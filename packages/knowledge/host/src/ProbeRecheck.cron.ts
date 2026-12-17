/**
 * Re-ask, every hour, the probes of each step's current version, and raise a `Recheck` challenge where the world
 * moved: a Blocked step's dependency now holds, or a Cleared step's probe now fails. The one thing not to break: the
 * recheck only proposes; it never changes an answer, and a version, probe and answer it raised before is refused
 * `AlreadyChallenged` rather than raised twice.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-probe-recheck-runs-hourly
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Identifier } from "@alchemy.run/domain/Aggregate"

import * as Span from "@beep/observability/Span"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { actorOfCaller } from "@inventory/knowledge-domain/Actor/Caller.rules"
import { currentClaim } from "@inventory/knowledge-domain/WorkItem/Correction.rules"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { challengeOf, probesToRecheck } from "@inventory/knowledge-domain/WorkItem/Recheck.rules"
import { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import type { Published } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import { WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import type * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"

import { knowledgeGitHubSettings } from "./KnowledgeGitHub.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * One run of the recheck: the organization whose steps it rechecks, and when it started
 *
 * **Details**
 *
 * The start names the run: each challenge it raises is sent under an id made from it, so a second run raises under
 * new ids and the model, not the id, refuses a repeat.
 *
 * @see {@link RecheckRun.Encoded} for the organization id and start time the cron supplies.
 * @category models
 */
export class RecheckRun extends S.Opaque<RecheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "Organization whose steps are rechecked" }),
    startedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the run started" })
  }).pipe(
    $I.annotate("RecheckRun", {
      description: "One run of the recheck: the organization whose steps it rechecks, and when it started"
    })
  )
) {}

export declare namespace RecheckRun {
  /**
   * The run as it is written.
   *
   * @see {@link RecheckRun} for the schema that reads the organization and the start time.
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly startedAt: string
  }
}

/**
 * What one run did: the challenges it raised, those the model refused as raised before, and those refused otherwise
 *
 * @see {@link RecheckTotals.Encoded} for the three counts a run's summary carries.
 * @category models
 */
export class RecheckTotals extends S.Opaque<RecheckTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    raised: S.Int.annotateKey({ description: "Challenges the model recorded" }),
    alreadyChallenged: S.Int.annotateKey({ description: "Challenges refused as raised by an earlier run" }),
    refused: S.Int.annotateKey({ description: "Challenges refused for another reason, each logged" })
  }).pipe(
    $I.annotate("RecheckTotals", {
      description:
        "What one run did: the challenges it raised, those the model refused as raised before, and those refused otherwise"
    })
  )
) {}

export declare namespace RecheckTotals {
  /**
   * The totals as they are written.
   *
   * @see {@link RecheckTotals} for the schema that reads these counts back.
   * @category models
   */
  export interface Encoded {
    readonly raised: number
    readonly alreadyChallenged: number
    readonly refused: number
  }
}

/**
 * The hourly cron expression that starts the recheck on the model Worker: half past each hour, apart from the other
 * hourly work of the Worker on the hour.
 *
 * @category constants
 */
export const probeRecheckCron = "30 * * * *"

/** What became of one challenge the recheck sent. */
const RecheckOutcome = LiteralKit(["Raised", "AlreadyChallenged", "Refused"])
type RecheckOutcome = typeof RecheckOutcome.Type

/** The totals of a run's outcomes, each counted by its own word. */
const totalsOf = (outcomes: ReadonlyArray<RecheckOutcome>): RecheckTotals =>
  RecheckTotals.make({
    raised: A.filter(outcomes, RecheckOutcome.is.Raised).length,
    alreadyChallenged: A.filter(outcomes, RecheckOutcome.is.AlreadyChallenged).length,
    refused: A.filter(outcomes, RecheckOutcome.is.Refused).length
  })

/** What a run that could not read the steps did: nothing, and the next hour's run asks again. */
const nothingRaised = RecheckTotals.make({ raised: 0, alreadyChallenged: 0, refused: 0 })

/** The run the recheck acts under: an agent named `Recheck`, capped at editor. */
const recheckRun = AgentRun.make({ agent: "Recheck", maxRole: Role.Enum.editor })

/**
 * The recheck as it acts on the model: the system, as the `Recheck` agent, in the step's organization.
 * `SubmitProposal` takes a `Recheck` proposer from this actor only.
 */
const rechecker = (organizationId: OrganizationId) =>
  actorOfCaller(
    KnowledgeCaller.cases.Agent.make({
      organizationId,
      memberId: MemberId.make("system"),
      role: recheckRun.maxRole,
      run: recheckRun
    })
  )

/**
 * The id a challenge is proposed and sent under: the step, the head it was read at, the probe's place in the version,
 * and the run's start. A resend within one run answers its first receipt; a later run names a new proposal.
 */
const challengeIdOf = ({
  run,
  state,
  index
}: {
  readonly run: RecheckRun
  readonly state: Published
  readonly index: number
}): ProposalId =>
  ProposalId.make(`recheck/${state.item}@${state.head}/${index}/${DateTime.toEpochMillis(run.startedAt)}`)

/** Send one challenge as the recheck, and say what became of it: a refusal other than a repeat is logged. */
const sendChallenge = Effect.fn("ProbeRecheck.send")(function* (
  challenge: Submit.Command
): Effect.fn.Return<RecheckOutcome, never, Identifier<typeof WorkItem>> {
  const steps = yield* WorkItem
  return yield* steps.send(challenge, { commandId: challenge.proposalId }).pipe(
    Effect.provideService(CurrentActor, rechecker(challenge.organizationId)),
    Effect.as(RecheckOutcome.Enum.Raised),
    Effect.catchTag("AlreadyChallenged", () => Effect.succeed(RecheckOutcome.Enum.AlreadyChallenged)),
    Effect.catch((refusal) =>
      Effect.logWarning("The probe recheck's challenge was refused; the next run asks again").pipe(
        Effect.annotateLogs({ "error.type": Span.errorType(refusal), "app.step": challenge.item }),
        Effect.as(RecheckOutcome.Enum.Refused)
      )
    )
  )
})

/**
 * Ask each probe of one published step's current version again, and send a challenge for each answer that contradicts
 * it.
 */
const recheckStep = Effect.fn("ProbeRecheck.step")(function* ({
  run,
  state
}: {
  readonly run: RecheckRun
  readonly state: Published
}): Effect.fn.Return<ReadonlyArray<RecheckOutcome>, never, ProbeReader | Identifier<typeof WorkItem>> {
  const reader = yield* ProbeReader
  const probes = O.match(currentClaim(state.versions), { onNone: () => A.empty<Probe>(), onSome: probesToRecheck })
  const sent = yield* Effect.forEach(
    probes,
    (probe, index) =>
      reader.observe(probe).pipe(
        Effect.map(
          O.flatMap((result) => challengeOf({ state, result, proposalId: challengeIdOf({ run, state, index }) }))
        ),
        Effect.flatMap(
          O.match({
            onNone: () => Effect.succeedNone,
            onSome: (challenge) => sendChallenge(challenge).pipe(Effect.asSome)
          })
        )
      ),
    { concurrency: 1 }
  )
  return A.getSomes(sent)
})

/**
 * Recheck one organization's steps and raise a challenge for each current version a probe now contradicts.
 *
 * **Details**
 *
 * The steps are listed from the organization's version rows, and each is read from the model itself, so a challenge
 * is sent at the head the model holds. A Blocked step is asked the probe of its dependency, a Cleared step the probes
 * it was accepted with; a challenge goes to the model as a `SubmitProposal` from the recheck, under an id named from
 * the run (`RecheckRun`). A probe that could not be read raises nothing.
 *
 * **Gotchas**
 *
 * The recheck never sends anything but a proposal: no accept, reject or withdrawal, so no answer changes until a person
 * rules on the challenge. A version, probe and answer raised by an earlier run is refused by the model
 * `AlreadyChallenged`, counted, and raised no more.
 *
 * @category programs
 */
export const recheckProbes = Effect.fn("ProbeRecheck.run")(function* (
  run: RecheckRun
): Effect.fn.Return<RecheckTotals, StorageUnavailable, VersionRows | ProbeReader | Identifier<typeof WorkItem>> {
  const rows = yield* VersionRows
  const steps = yield* WorkItem
  const listed = yield* rows.rows(run.organizationId)
  const outcomes = yield* Effect.forEach(
    A.filter(listed, WorkItemState.guards.Published),
    (row) =>
      steps
        .get(WorkItem.ref(`${run.organizationId}/${row.item}`))
        .pipe(
          Effect.flatMap((state) =>
            WorkItemState.guards.Published(state)
              ? recheckStep({ run, state })
              : Effect.succeed(A.empty<RecheckOutcome>())
          )
        ),
    { concurrency: 1 }
  )
  return totalsOf(A.flatten(outcomes))
})

/**
 * Run the recheck from the model Worker's hourly cron, for the organization whose knowledge the Worker reads, and say
 * in the log what it raised.
 *
 * **Details**
 *
 * The organization is the one the knowledge model's GitHub settings name (`KNOWLEDGE_GITHUB_ORGANIZATION`): the
 * probes are read from that repository, so no other organization's steps are asked. A Worker given no organization
 * rechecks nothing. A read of the version rows that fails is logged and left for the next hour's run.
 *
 * **Example** (Run the recheck as the cron does)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { recheckOnCron } from "@inventory/knowledge-host/ProbeRecheck"
 *
 * // Inside the model Worker's runtime, with the knowledge model and its stores built.
 * export const fire = recheckOnCron().pipe(Effect.asVoid)
 * ```
 *
 * @category programs
 */
export const recheckOnCron = Effect.fn("ProbeRecheck.cron")(function* (): Effect.fn.Return<
  void,
  never,
  VersionRows | ProbeReader | Identifier<typeof WorkItem>
> {
  const organization = yield* Config.option(Config.schema(OrganizationId, knowledgeGitHubSettings.organization)).pipe(
    Effect.catchTag("ConfigError", () =>
      Effect.logWarning(
        "The probe recheck could not read the knowledge organization setting; nothing was rechecked"
      ).pipe(Effect.as(O.none<OrganizationId>()))
    )
  )
  const startedAt = yield* DateTime.now
  const totals = yield* O.match(organization, {
    onNone: () => Effect.succeed(nothingRaised),
    onSome: (organizationId) =>
      recheckProbes(RecheckRun.make({ organizationId, startedAt })).pipe(
        Effect.catchTag("StorageUnavailable", () =>
          Effect.logWarning("The probe recheck could not read the published steps; the next run asks again").pipe(
            Effect.as(nothingRaised)
          )
        )
      )
  })
  yield* Effect.logInfo(
    `The probe recheck raised ${totals.raised} challenges; ${totals.alreadyChallenged} were raised before and ${totals.refused} were refused`
  )
})
