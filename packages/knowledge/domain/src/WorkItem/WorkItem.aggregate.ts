/**
 * One publication stream per organization and numbered goal step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { Unpublished, WorkItemState } from "./WorkItem.state.ts"
import {
  AWithdrawalIsFinal,
  AcceptedAtTheReviewedHead,
  AnAgentsClearedCarriesItsProbe,
  AnAgentsRefutedCarriesAProbe,
  EveryRulingIsSigned,
  OnlyAPersonRules,
  OnlyAnAdminRules,
  RecordedTimeNeverGoesBack
} from "./WorkItem.transition.ts"
import {
  AWithdrawalIsFinal,
  AcceptedAtTheReviewedHead,
  AnAgentsClearedCarriesItsProbe,
  AnAgentsRefutedCarriesAProbe,
  EveryRulingIsSigned,
  OnlyAPersonRules,
  OnlyAnAdminRules,
  RecordedTimeNeverGoesBack
} from "./WorkItem.transition.ts"
import * as Accept from "./commands/AcceptProposal.command.ts"
import * as Reject from "./commands/RejectProposal.command.ts"
import * as Submit from "./commands/SubmitProposal.command.ts"
import * as Withdraw from "./commands/WithdrawPublication.command.ts"
import * as Accepted from "./events/ProposalAccepted.event.ts"
import * as Rejected from "./events/ProposalRejected.event.ts"
import * as Submitted from "./events/ProposalSubmitted.event.ts"
import * as PublishedEvent from "./events/PublicationVersionPublished.event.ts"
import * as WithdrawnEvent from "./events/PublicationWithdrawn.event.ts"

/**
 * Review and publish claims about one numbered step.
 *
 * **Details**
 *
 * Each organization keeps its own history with the envelope time of each committed event.
 *
 * @category models
 */
export class WorkItem extends Domain.Aggregate(
  "WorkItem",
  {
    id: S.String,
    state: WorkItemState,
    initial: Unpublished.make({}),
    commands: [Submit.Command, Accept.Command, Reject.Command, Withdraw.Command],
    transitions: {
      OnlyAPersonRules,
      OnlyAnAdminRules,
      EveryRulingIsSigned,
      AcceptedAtTheReviewedHead,
      AWithdrawalIsFinal,
      RecordedTimeNeverGoesBack,
      AnAgentsClearedCarriesItsProbe,
      AnAgentsRefutedCarriesAProbe
    },
    keyOf: (cmd) => `${cmd.organizationId}/${cmd.item}`,
    decide: {
      SubmitProposal: (state, cmd, ctx) => Submit.decide({ state, cmd, now: ctx.now }),
      AcceptProposal: (state, cmd, ctx) => Accept.decide({ state, cmd, ctx }),
      RejectProposal: (state, cmd, ctx) => Reject.decide({ state, cmd, ctx }),
      WithdrawPublication: (state, cmd, ctx) => Withdraw.decide({ state, cmd, ctx })
    },
    evolve: {
      ProposalSubmitted: (state, event, envelope) => Submitted.evolve({ state, event, envelope }),
      ProposalAccepted: (state, event) => Accepted.evolve({ state, event }),
      ProposalRejected: (state, event) => Rejected.evolve({ state, event }),
      PublicationVersionPublished: (state, event, envelope) => PublishedEvent.evolve({ state, event, envelope }),
      PublicationWithdrawn: (state, event, envelope) => WithdrawnEvent.evolve({ state, event, envelope })
    },
    reply: {
      SubmitProposal: (_state, events) => {
        // Each successful submission commits exactly one ProposalSubmitted.
        const submitted = A.getUnsafe(
          A.filter(events, (event) => "proposal" in event),
          0
        )
        return Struct.pick(submitted.proposal, ["proposalId", "digest"])
      },
      AcceptProposal: (state) => ({ head: state.head }),
      RejectProposal: (state) => ({ head: state.head }),
      WithdrawPublication: (state) => ({ head: state.head })
    }
  },
  $I.named("WorkItem", { description: "Review and publish claims about one numbered step." })
) {}
