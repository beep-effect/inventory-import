/**
 * The four commands that can change a step.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"

import { $I } from "../../internal/identity.ts"
import type { Proposal } from "../values/Proposal.value.ts"
import type { Ruler } from "../values/Ruler.value.ts"
import * as Accept from "./AcceptProposal.command.ts"
import * as Reject from "./RejectProposal.command.ts"
import * as Submit from "./SubmitProposal.command.ts"
import * as Withdraw from "./WithdrawPublication.command.ts"

/**
 * A submission or ruling on a numbered step.
 *
 * @see {@link WorkItemCommand.Encoded} for the requests on the wire.
 * @category models
 */
export const WorkItemCommand = S.Union([Submit.Command, Accept.Command, Reject.Command, Withdraw.Command]).pipe(
  $I.annotate("WorkItemCommand", { description: "A submission or ruling on a numbered step." }),
  S.toTaggedUnion("_tag")
)
export type WorkItemCommand = typeof WorkItemCommand.Type
export declare namespace WorkItemCommand {
  /**
   * The caller supplies the claim. The model adds its digest and submission time.
   *
   * @see {@link WorkItemCommand} for how the command tag selects the schema that decodes the request.
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "SubmitProposal"
        readonly organizationId: string
        readonly item: string
        readonly proposalId: string
        readonly state: Proposal.Encoded["state"]
        readonly reason: Proposal.Encoded["reason"]
        readonly validFrom: string
        readonly correction?: Correction.Encoded
        readonly support: Proposal.Encoded["support"]
        readonly probes: Proposal.Encoded["probes"]
        readonly proposer: Proposal.Encoded["proposer"]
        readonly head: number
        readonly note?: string
      }
    | {
        readonly _tag: "AcceptProposal"
        readonly organizationId: string
        readonly item: string
        readonly head: number
        readonly ruler: Ruler.Encoded
        readonly openedAt: string
        readonly proposalId: string
        readonly digest: string
        readonly probes: Proposal.Encoded["probes"]
      }
    | {
        readonly _tag: "RejectProposal"
        readonly organizationId: string
        readonly item: string
        readonly head: number
        readonly ruler: Ruler.Encoded
        readonly openedAt: string
        readonly proposalId: string
        readonly digest: string
        readonly returnReason: ReturnReason.Encoded
      }
    | {
        readonly _tag: "WithdrawPublication"
        readonly organizationId: string
        readonly item: string
        readonly head: number
        readonly ruler: Ruler.Encoded
        readonly openedAt: string
      }
}
