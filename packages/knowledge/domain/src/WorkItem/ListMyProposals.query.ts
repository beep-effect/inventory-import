/**
 * The acting proposer’s claims and review outcomes without private notes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ProposalRows } from "./ProposalRows.port.ts"
import { ProposalRowsProjection } from "./ProposalRows.projection.ts"
import { pageOf, proposalsOf } from "./Reading.rules.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { Proposer } from "./values/Proposer.value.ts"

/**
 * The acting proposer’s claims and review outcomes without private notes.
 *
 * @category models
 */
export class ListMyProposals extends Domain.Query(
  "ListMyProposals",
  {
    input: {},
    success: S.Struct({
      ...Struct.omit(Proposal.fields, ["note", "proposer"]),
      status: ProposalStatus.annotateKey({ description: "Review status." }),
      returnReason: ReturnReason.annotateKey({ description: "Reason for a return." }).pipe(S.OptionFromOptionalKey),
      itemWithdrawn: S.Boolean.annotateKey({ description: "Whether the step was withdrawn." })
    }),
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable],
    paged: true,
    waitsFor: [ProposalRowsProjection]
  },
  $I.named("ListMyProposals", {
    description: "The acting proposer’s claims and review outcomes without private notes."
  })
) {}

/**
 * Serve ListMyProposals under the authenticated session.
 *
 * @category layers
 */
export const ListMyProposalsLive = ListMyProposals.toLayer(
  Effect.gen(function* () {
    const store = yield* ProposalRows
    return Effect.fn("ListMyProposals.read")(function* (_input, page): Effect.fn.Return<
      Domain.Query.ResultOf<typeof ListMyProposals>,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const streams = yield* store.rows(actor.organizationId)
      const mine = A.filter(proposalsOf(actor.organizationId)(streams), ({ proposal }) => {
        const who = proposal.proposer
        if (Proposer.guards.Recheck(who) || who.memberId !== actor.memberId) return false
        return Proposer.guards.Agent(who)
          ? O.exists(actor.agent, (run) => run.agent === who.agent)
          : O.isNone(actor.agent)
      })
      const rows = A.map(mine, ({ proposal, status, returnReason, itemWithdrawn }) => ({
        ...Struct.omit(proposal, ["note", "proposer"]),
        status,
        returnReason,
        itemWithdrawn
      }))
      return pageOf<(typeof rows)[number]>((row) => `${row.item}/${row.proposalId}`)(page)(rows)
    })
  })
)
