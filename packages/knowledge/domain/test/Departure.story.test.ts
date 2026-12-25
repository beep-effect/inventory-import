/**
 * A proposal belongs to one organization even when another reviews the same step.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { ForgetWorkItem } from "@inventory/knowledge-domain/WorkItem/ForgetWorkItem.rewrite"
import { reviewOf } from "@inventory/knowledge-domain/WorkItem/Ruling.rules"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import * as Submitted from "@inventory/knowledge-domain/WorkItem/events/ProposalSubmitted.event"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"

import { currentDigest, evidence, identity, item, organizationId } from "./commandStory.ts"

class KnowledgeDeparture extends Domain.Model("KnowledgeDeparture", {
  aggregates: [WorkItem],
  rewrites: [ForgetWorkItem]
}) {}
const story = Story.make(KnowledgeDeparture)
const other = identity("OtherOrganization")
const stream = (org: OrganizationId) => WorkItem.ref(`${org}/${item}`)
const proposalId = ProposalId.make("p1")
const submitted = (actor: typeof other) =>
  Story.given(
    stream(actor.organizationId),
    Submitted.Event.make({
      organizationId: actor.organizationId,
      proposal: Proposal.make({
        item,
        proposalId,
        head: Revision.make(0),
        digest: currentDigest,
        state: "Blocked",
        reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
        support: [evidence],
        probes: [],
        proposer: Proposer.cases.Person.make({ memberId: actor.memberId }),
        submittedAt: DateTime.makeUnsafe(1),
        validFrom: DateTime.makeUnsafe(1),
        correction: O.none(),
        note: O.none()
      })
    })
  )

it.effect("deletes only the departing organization's proposal for the step", () =>
  story(
    submitted(identity("Editor")),
    submitted(other),
    Story.state(stream(organizationId), (state) => expect(HashMap.has(reviewOf(state).pending, proposalId)).toBe(true)),
    Story.rewrite(stream(organizationId), ForgetWorkItem.make({})),
    Story.state(stream(organizationId), (state) => expect(state).toEqual(WorkItem.definition.initial)),
    Story.state(stream(other.organizationId), (state) =>
      expect(reviewOf(state).pending.pipe(HashMap.get(proposalId), O.getOrThrow).proposer).toEqual(
        Proposer.cases.Person.make({ memberId: other.memberId })
      )
    )
  )
)
