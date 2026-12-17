/**
 * The signing page's state: the proposal its address names, the two signed rulings and the return's open dialog. The
 * one thing a reader must not break: the passkey is asked once per press, before the ruling is sent, and the ruling is
 * sent once and never again, so a lost answer never prompts a second touch or records a second ruling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { apiRuntime, invalidate } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { AcceptPayload, RejectPayload } from "@inventory/knowledge-contract/Ruling.payload"
import { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import type { PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import type { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import type { RulingToSign } from "@inventory/knowledge-contract/values/RulingToSign.value"
import { location } from "@inventory/ui/Route.atoms"

import type { KnowledgeCallFailure, KnowledgeClient, KnowledgeClientShape } from "./Knowledge.runtime.ts"
import { knowledgeApi } from "./Knowledge.runtime.ts"
import type { PasskeyNotSigned } from "./Passkey.browser.ts"
import { signedOver } from "./Passkey.browser.ts"
import { proposalIdOf } from "./Signing.rules.ts"
import type { RulingRecorded } from "./values/RulingRecorded.value.ts"

/** What a recorded ruling makes stale: the pending proposal it ruled on. */
const pendingKeys = ["knowledge-pending-proposal"]

/**
 * The proposal the page's address names, as the site reads it for the person signed in: pending with what to sign,
 * or `NotPending` (ruled already, unknown, another organization's, or an address that names none).
 *
 * @category constants
 */
export const pendingProposal = knowledgeApi.query(
  (client, get): Effect.Effect<PendingProposalAnswer, KnowledgeCallFailure> =>
    O.match(proposalIdOf(get(location).path), {
      onNone: () => Effect.succeed(PendingProposalAnswer.cases.NotPending.make({})),
      onSome: (proposalId) => client.pendingProposal(GetPendingProposalInput.make({ proposalId }))
    }),
  { reactivityKeys: O.some(pendingKeys), keep: "Unwatched" }
)

/**
 * Whether the return's dialog is open.
 *
 * @category constants
 */
export const returnOpen = Atom.make(false)

/**
 * The reason chosen in the return's dialog, none until one is.
 *
 * @category constants
 */
export const returnReasonChosen = Atom.make(O.none<ReturnReason>())

/** Every way a signed ruling can fail: no passkey touch, or the route did not record it. */
type SigningFailure = PasskeyNotSigned | KnowledgeCallFailure | NotSentElsewhere

/** What both rulings carry: the proposal as reviewed, the ruling's own command id and the person's assertion. */
const sealed = (ruling: {
  readonly pending: PendingProposalAnswer.Pending
  readonly toSign: RulingToSign
  readonly assertion: PasskeyAssertion
}) => ({
  item: ruling.pending.item,
  proposalId: ruling.pending.proposalId,
  digest: ruling.pending.digest,
  head: ruling.pending.head,
  openedAt: ruling.pending.openedAt,
  commandId: ruling.toSign.commandId,
  assertion: ruling.assertion
})

/** Sends a signed ruling once, and reads the proposal again once it is recorded. */
const recorded = (
  send: (client: KnowledgeClientShape) => Effect.Effect<RulingRecorded, KnowledgeCallFailure>
): Effect.Effect<RulingRecorded, KnowledgeCallFailure | NotSentElsewhere, KnowledgeClient> =>
  knowledgeApi.ask(send).pipe(Effect.tap(() => Effect.sync(() => invalidate(pendingKeys))))

/**
 * Accepts the proposal: one passkey touch over the accept's digest, then the accept sent once.
 *
 * @category programs
 */
export const acceptAndSign = apiRuntime.fn<PendingProposalAnswer.Pending>()(
  Effect.fnUntraced(function* (
    pending: PendingProposalAnswer.Pending
  ): Effect.fn.Return<RulingRecorded, SigningFailure, KnowledgeClient> {
    const assertion = yield* signedOver(pending.accept.digest)
    const probes = A.map(pending.probes, (result) => result.probe)
    const payload = AcceptPayload.make({ ...sealed({ pending, toSign: pending.accept, assertion }), probes })
    return yield* recorded((client) => client.accept(payload))
  })
)

/**
 * The return the person chose: the proposal and why it goes back.
 *
 * @category models
 */
interface ReturnChosen {
  readonly pending: PendingProposalAnswer.Pending
  readonly returnReason: ReturnReason
}

/**
 * Returns the proposal with the chosen reason: one passkey touch over the return's digest, then the return sent once.
 *
 * @category programs
 */
export const rejectAndSign = apiRuntime.fn<ReturnChosen>()(
  Effect.fnUntraced(function* (
    chosen: ReturnChosen
  ): Effect.fn.Return<RulingRecorded, SigningFailure, KnowledgeClient> {
    const { pending, returnReason } = chosen
    const assertion = yield* signedOver(pending.reject.digest)
    const payload = RejectPayload.make({ ...sealed({ pending, toSign: pending.reject, assertion }), returnReason })
    return yield* recorded((client) => client.reject(payload))
  })
)
