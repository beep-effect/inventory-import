/**
 * The signing page's state: the proposal its address names, the two signed rulings and the return's open dialog. The
 * one thing a reader must not break: a signed ruling is kept until it is recorded, and Try again sends that same
 * ruling, so a lost answer never prompts a second touch or records a second ruling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { apiRuntime, invalidate } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { AcceptPayload, RejectPayload } from "@inventory/knowledge-contract/Ruling.payload"
import { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import type { PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import type { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { location } from "@inventory/ui/Route.atoms"

import type { KnowledgeCallFailure, KnowledgeClient, KnowledgeClientShape } from "./Knowledge.runtime.ts"
import { knowledgeApi } from "./Knowledge.runtime.ts"
import type { PasskeyNotSigned } from "./Passkey.browser.ts"
import { signedOver } from "./Passkey.browser.ts"
import { keptToResend, proposalIdOf } from "./Signing.rules.ts"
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

/** The proposal the page's address names, none for an address that names none: what the rulings are kept under. */
type ProposalKey = O.Option<ProposalId>

/**
 * The accept signed for a proposal and not yet recorded: what Try again sends after a send failed, so the server's
 * dedup by command id records it once and the person is not asked for a second touch. None once it is recorded.
 *
 * @category constants
 */
export const keptAcceptOf = perKey((_: ProposalKey) => Atom.make(O.none<AcceptPayload>()).pipe(Atom.keepAlive))

/**
 * The return signed for a proposal and not yet recorded, kept as the accept is.
 *
 * @category constants
 */
export const keptReturnOf = perKey((_: ProposalKey) => Atom.make(O.none<RejectPayload>()).pipe(Atom.keepAlive))

/** What both rulings carry: the proposal as reviewed, the ruling's own command id and the person's assertion. */
const sealed = (ruling: {
  readonly pending: PendingProposalAnswer.Pending
  readonly toSign: PendingProposalAnswer.Pending["accept"]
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

/**
 * The payload of one ruling: the one kept from an earlier press when it is the same ruling, with no touch, else one
 * passkey touch and a new payload, kept before it is sent.
 */
const keptOrSigned = <P extends { readonly commandId: string }>(ruling: {
  readonly kept: Atom.Writable<O.Option<P>>
  readonly toSign: PendingProposalAnswer.Pending["accept"]
  readonly signed: (assertion: PasskeyAssertion) => P
  readonly get: Atom.FnContext
}): Effect.Effect<P, PasskeyNotSigned> =>
  O.match(keptToResend({ kept: ruling.get(ruling.kept), commandId: ruling.toSign.commandId }), {
    onSome: Effect.succeed,
    onNone: () =>
      signedOver(ruling.toSign.digest).pipe(
        Effect.map(ruling.signed),
        Effect.tap((fresh) => Effect.sync(() => ruling.get.set(ruling.kept, O.some(fresh))))
      )
  })

/** Sends a signed ruling; once it is recorded, lets go of the kept payload and reads the proposal again. */
const recorded = (ruling: {
  readonly send: (client: KnowledgeClientShape) => Effect.Effect<RulingRecorded, KnowledgeCallFailure>
  readonly forget: () => void
}): Effect.Effect<RulingRecorded, KnowledgeCallFailure | NotSentElsewhere, KnowledgeClient> =>
  knowledgeApi.ask(ruling.send).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        ruling.forget()
        invalidate(pendingKeys)
      })
    )
  )

/**
 * Accepts the proposal its address names: one passkey touch over the accept's digest, then the accept sent; Try again
 * after a send failed sends the same signed accept, with no second touch.
 *
 * @category programs
 */
export const acceptAndSignOf = perKey((key: ProposalKey) =>
  apiRuntime.fn<PendingProposalAnswer.Pending>()(
    (pending, get): Effect.Effect<RulingRecorded, SigningFailure, KnowledgeClient> => {
      const kept = keptAcceptOf(key)
      const signed = (assertion: PasskeyAssertion) =>
        AcceptPayload.make({
          ...sealed({ pending, toSign: pending.accept, assertion }),
          probes: A.map(pending.probes, (result) => result.probe)
        })
      return keptOrSigned({ kept, toSign: pending.accept, signed, get }).pipe(
        Effect.flatMap((payload) =>
          recorded({ send: (client) => client.accept(payload), forget: () => get.set(kept, O.none()) })
        )
      )
    }
  )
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
 * Returns the proposal its address names with the chosen reason: one passkey touch over the return's digest, then the
 * return sent; Try again after a send failed sends the same signed return, with no second touch.
 *
 * @category programs
 */
export const rejectAndSignOf = perKey((key: ProposalKey) =>
  apiRuntime.fn<ReturnChosen>()(
    ({ pending, returnReason }, get): Effect.Effect<RulingRecorded, SigningFailure, KnowledgeClient> => {
      const kept = keptReturnOf(key)
      const signed = (assertion: PasskeyAssertion) =>
        RejectPayload.make({ ...sealed({ pending, toSign: pending.reject, assertion }), returnReason })
      return keptOrSigned({ kept, toSign: pending.reject, signed, get }).pipe(
        Effect.flatMap((payload) =>
          recorded({ send: (client) => client.reject(payload), forget: () => get.set(kept, O.none()) })
        )
      )
    }
  )
)

/**
 * The proposal the page's address names, none for an address that names none: the key of the page's rulings, so a
 * ruling on one proposal is never shown on another's page.
 *
 * @category constants
 */
export const proposalKey = Atom.map(location, (here) => proposalIdOf(here.path))
