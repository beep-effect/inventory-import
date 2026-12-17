/**
 * What the knowledge routes send the model through, once they have read what only the server may fill: the four
 * commands of the server Api, the two reads an agent's `knowledge:read` token reaches, and the pending proposal a
 * person signs a ruling on, each sent as its caller.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import type { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import type { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import type { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { ListMyProposalsInput } from "@inventory/knowledge-contract/values/ListMyProposalsInput.value"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"

import { $I } from "../internal/identity.ts"
import type { NotPermitted } from "./WorkItem.rejection.ts"
import type * as Accept from "./commands/AcceptProposal.command.ts"
import type * as Reject from "./commands/RejectProposal.command.ts"
import type * as Submit from "./commands/SubmitProposal.command.ts"
import type * as Withdraw from "./commands/WithdrawPublication.command.ts"
import type { MyProposalPage } from "./values/MyProposalPage.value.ts"

/**
 * One command sent as its caller, under the id the model keeps it by: a resend under that id answers the first
 * receipt instead of acting again.
 *
 * @category models
 */
export interface Sent<Command> {
  readonly caller: KnowledgeCaller
  readonly commandId: string
  readonly command: Command
}

/**
 * The rejections `SubmitProposal` declares.
 *
 * @category models
 */
export type SubmitRefusal = InstanceType<(typeof Submit.Command.rejects)[number]>

/**
 * The rejections `AcceptProposal` declares.
 *
 * @category models
 */
export type AcceptRefusal = InstanceType<(typeof Accept.Command.rejects)[number]>

/**
 * The rejections `RejectProposal` declares.
 *
 * @category models
 */
export type RejectRefusal = InstanceType<(typeof Reject.Command.rejects)[number]>

/**
 * The rejections `WithdrawPublication` declares.
 *
 * @category models
 */
export type WithdrawRefusal = InstanceType<(typeof Withdraw.Command.rejects)[number]>

/**
 * What a submitted proposal answers: its id and the digest the model computed over its claim.
 *
 * @category models
 */
export interface Submitted {
  readonly proposalId: ProposalId
  readonly digest: Digest
}

/**
 * What a ruling answers: the publication head after it.
 *
 * @category models
 */
export interface Ruled {
  readonly head: Revision
}

/**
 * The members provided by `KnowledgeCommands`.
 *
 * @category services
 */
export interface KnowledgeCommandsShape {
  /** Send {@link Submit.Command} as its caller. */
  readonly submit: (sent: Sent<Submit.Command>) => Effect.Effect<Submitted, SubmitRefusal | StorageUnavailable>
  /** Send {@link Accept.Command} as its caller. */
  readonly accept: (sent: Sent<Accept.Command>) => Effect.Effect<Ruled, AcceptRefusal | StorageUnavailable>
  /** Send {@link Reject.Command} as its caller. */
  readonly reject: (sent: Sent<Reject.Command>) => Effect.Effect<Ruled, RejectRefusal | StorageUnavailable>
  /** Send {@link Withdraw.Command} as its caller. */
  readonly withdraw: (sent: Sent<Withdraw.Command>) => Effect.Effect<Ruled, WithdrawRefusal | StorageUnavailable>
  /** Read one step's published answer as its caller. */
  readonly workItem: (read: {
    readonly caller: KnowledgeCaller
    readonly input: GetWorkItemInput
  }) => Effect.Effect<WorkItemAnswer, NotPermitted | StorageUnavailable>
  /** Read a page of the caller's own proposals, as its caller. */
  readonly myProposals: (read: {
    readonly caller: KnowledgeCaller
    readonly input: ListMyProposalsInput
  }) => Effect.Effect<MyProposalPage, NotPermitted | StorageUnavailable>
  /** Read one proposal waiting for a ruling, with the rulings to sign, as its caller. */
  readonly pendingProposal: (read: {
    readonly caller: KnowledgeCaller
    readonly input: GetPendingProposalInput
  }) => Effect.Effect<PendingProposalAnswer, NotPermitted | StorageUnavailable>
}

/**
 * The knowledge model as the routes reach it. The site supplies it over its models; a test, a recording twin.
 *
 * @category services
 */
export class KnowledgeCommands extends Context.Service<KnowledgeCommands, KnowledgeCommandsShape>()(
  $I.id("KnowledgeCommands")
) {}
