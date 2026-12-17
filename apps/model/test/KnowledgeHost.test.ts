/**
 * The knowledge model as the model Worker hosts it (`modelsOn`, on one platform with every other model): two accepts
 * sent at once at one head, one commits and the other is refused `HeadMoved`; a resend of each under its own id, after
 * its reply was lost and again 31 days later on the platform's clock, answers what it first answered and commits
 * nothing more. The one thing not to break: a command id answers its first receipt for as long as the Worker keeps
 * receipts, which `Retention.test.ts` holds at forever on the deployed platform.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { Actor, CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { rulingDigest, validatedProposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
import { SessionLabel } from "@inventory/knowledge-domain/WorkItem/values/SessionLabel.value"
import { Signed } from "@inventory/knowledge-domain/WorkItem/values/Signed.value"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"

const organizationId = OrganizationId.make("org_prairie")
const item = WorkItemRef.make("goals/knowledge-host#1")

/** The agent that proposes, as an editor of the organization. */
const proposer = Actor.make({
  organizationId,
  memberId: MemberId.make("EditorAgent"),
  role: "editor",
  agent: O.some(AgentRun.make({ agent: "Assistant", maxRole: "editor" }))
})

/** The administrator who rules, in person. */
const ruler = Actor.make({ organizationId, memberId: MemberId.make("Benjamin"), role: "admin", agent: O.none() })

/** A claim that the step waits on `pullRequest`, proposed as `proposalId` at head zero. */
const submission = ({ proposalId, pullRequest }: { readonly proposalId: string; readonly pullRequest: number }) =>
  Submit.Command.make({
    organizationId,
    item,
    head: 0,
    proposalId: ProposalId.make(proposalId),
    state: "Blocked",
    reason: Reason.cases.WaitsOnPullRequest.make({ number: pullRequest }),
    validFrom: DateTime.makeUnsafe(10),
    correction: O.none(),
    support: [
      EvidenceRef.make({
        pointer: Pointer.cases.PullRequest.make({ number: pullRequest, head: Str.repeat("b", 40) }),
        digest: O.none(),
        authorship: "Independent"
      })
    ],
    probes: [],
    proposer: Proposer.cases.Agent.make({
      memberId: proposer.memberId,
      agent: "Assistant",
      session: O.some(SessionLabel.make({ harness: "Codex", session: proposalId })),
      model: O.some("A")
    }),
    note: O.none()
  })

/** The administrator's accept of `submitted` at head zero, signed for `commandId`. */
const acceptance = ({ commandId, submitted }: { readonly commandId: string; readonly submitted: Submit.Command }) => {
  const digest = validatedProposalDigest(submitted)
  return Result.map(
    rulingDigest({
      organizationId,
      head: 0,
      commandId,
      ruling: "Accept",
      proposalId: submitted.proposalId,
      proposalDigest: digest
    }),
    (signed) =>
      Accept.Command.make({
        organizationId,
        item,
        head: 0,
        ruler: Ruler.make({
          memberId: ruler.memberId,
          role: ruler.role,
          agent: O.none(),
          signed: O.some(Signed.make({ keyId: KeyId.make("review-key"), digest: signed }))
        }),
        openedAt: DateTime.makeUnsafe(12),
        proposalId: submitted.proposalId,
        digest,
        probes: []
      })
  )
}

/** What a send answered, as a person reads it: committed, or the refusal by name. */
const answered = Result.match({
  onSuccess: () => "Committed",
  onFailure: (refusal: { readonly _tag: string }) => refusal._tag
})

/** A month and a day, past the platform's default 30-day window for receipts. */
const month = Duration.toMillis(Duration.days(31))

/**
 * The model Worker's models on a memory platform whose clock the test moves, with two claims pending on one step and
 * both accepts sent at once: what each first answered, the two accepts to send again, and the step's head to read.
 */
const raceOnHostedModels = Effect.gen(function* () {
  // The platform's clock: what it stamps a command with, and what a receipt's age is read against.
  const clock = MutableRef.make(1_000)
  const memory = InMemory.make({ now: () => MutableRef.get(clock) })
  const built = yield* Layer.build(
    modelsOn({
      platform: memory.layer,
      sessions: PeopleStillIn,
      catalogStores: CatalogTwins,
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey
    })
  )
  const client = Context.get(Context.get(built, HostedModels).knowledge, WorkItem)
  const ref = WorkItem.ref(`${organizationId}/${item}`)
  const first = submission({ proposalId: "p1", pullRequest: 704 })
  const second = submission({ proposalId: "p2", pullRequest: 705 })
  const submitted = yield* Effect.all(
    [
      client.send(first, { commandId: "submit-p1" }).pipe(Effect.result),
      client.send(second, { commandId: "submit-p2" }).pipe(Effect.result)
    ],
    { concurrency: 1 }
  ).pipe(Effect.provideService(CurrentActor, proposer))
  const acceptFirst = yield* Effect.fromResult(acceptance({ commandId: "accept-p1", submitted: first })).pipe(
    Effect.orDie
  )
  const acceptSecond = yield* Effect.fromResult(acceptance({ commandId: "accept-p2", submitted: second })).pipe(
    Effect.orDie
  )
  const bothAccepts = Effect.all(
    [
      client.send(acceptFirst, { commandId: "accept-p1" }).pipe(Effect.result),
      client.send(acceptSecond, { commandId: "accept-p2" }).pipe(Effect.result)
    ],
    { concurrency: "unbounded" }
  ).pipe(Effect.provideService(CurrentActor, ruler))
  const raced = yield* bothAccepts
  const head = Effect.map(client.get(ref), (state) => state.head)
  return { clock, submitted, bothAccepts, raced, head }
})

describe("the knowledge model on the model Worker's platform", () => {
  it.effect(
    "commits one of two accepts sent at once, refuses the other HeadMoved, and answers each resend as it first did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { submitted, bothAccepts, raced, head } = yield* raceOnHostedModels
      expect(A.map(submitted, answered)).toEqual(["Committed", "Committed"])
      // Whichever the platform takes first commits, and the other finds the head moved.
      expect(A.sort(A.map(raced, answered), Order.String)).toEqual(["Committed", "HeadMoved"])
      const afterRace = yield* head
      expect(afterRace).toBe(1)
      // The replies were lost after the commit and both are sent again under their ids: the winner answers its first
      // receipt, the loser is refused again, and nothing more is committed.
      const resent = yield* bothAccepts
      expect(resent).toEqual(raced)
      const afterResend = yield* head
      expect(afterResend).toBe(1)
    })
  )

  it.effect(
    "answers a resend 31 days later with its first receipt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { clock, bothAccepts, raced, head } = yield* raceOnHostedModels
      // Past the platform's default 30-day window for receipts.
      MutableRef.update(clock, (at) => at + month)
      const late = yield* bothAccepts
      expect(late).toEqual(raced)
      const afterLate = yield* head
      expect(afterLate).toBe(1)
    })
  )
})
