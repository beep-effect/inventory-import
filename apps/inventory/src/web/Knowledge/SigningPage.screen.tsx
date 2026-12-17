/**
 * Lets an admin read one pending proposal and sign a ruling on it with one passkey touch. The one thing a reader must
 * not break: nothing is sent before the person presses, and every ruling is signed by the passkey over the digest the
 * page shows.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf } from "@inventory/client/SayError.rules"
import type { AcceptPayload, RejectPayload } from "@inventory/knowledge-contract/Ruling.payload"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { PageHeader, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { RulingActions, RulingOutcome } from "./Ruling.component.tsx"
import {
  acceptAndSignOf,
  keptAcceptOf,
  keptReturnOf,
  pendingProposal,
  proposalKey,
  rejectAndSignOf,
  returnReasonChosen
} from "./Signing.atoms.ts"
import { signingWords } from "./Signing.data.ts"
import { keptToResend } from "./Signing.rules.ts"
import { SigningBody } from "./SigningBody.component.tsx"
import type { RulingRecorded } from "./values/RulingRecorded.value.ts"

/**
 * What the page shows, from the read and the two rulings on the proposal its address names: the answer and its
 * pending claim, whether a ruling was recorded or is out, the read's failure, whether nothing is left to sign, and
 * whether each Try again sends a ruling already signed.
 */
const signingView = ({
  read,
  accepted,
  returned,
  keptAccept,
  keptReturn
}: {
  readonly read: AsyncResult.AsyncResult<PendingProposalAnswer, unknown>
  readonly accepted: AsyncResult.AsyncResult<RulingRecorded, unknown>
  readonly returned: AsyncResult.AsyncResult<RulingRecorded, unknown>
  readonly keptAccept: O.Option<AcceptPayload>
  readonly keptReturn: O.Option<RejectPayload>
}) => {
  const answer = AsyncResult.value(read)
  const pending = O.flatMap(answer, O.liftPredicate(PendingProposalAnswer.guards.Pending))
  const recorded = AsyncResult.isSuccess(accepted) || AsyncResult.isSuccess(returned)
  const failed = AsyncResult.isFailure(read) && !read.waiting ? failureOf(read.cause) : O.none()
  return {
    answer,
    pending,
    recorded,
    failed,
    busy: accepted.waiting || returned.waiting,
    settled: recorded || O.isSome(failed) || O.exists(answer, PendingProposalAnswer.guards.NotPending),
    resendsAccept: O.exists(pending, (one) =>
      O.isSome(keptToResend({ kept: keptAccept, commandId: one.accept.commandId }))
    ),
    resendsReturn: O.exists(pending, (one) =>
      O.isSome(keptToResend({ kept: keptReturn, commandId: one.reject.commandId }))
    )
  }
}

/**
 * The signing page: the proposal its address names, what a ruling on it signs, and the two rulings, kept under that
 * proposal so another proposal's page never shows them. Loading says so with both buttons disabled; a proposal no
 * longer waiting says so with none; a failed read says why with Try again.
 *
 * @category constructors
 */
export function SigningPage() {
  const read = useAtomValue(pendingProposal)
  const readAgain = useAtomRefresh(pendingProposal)
  const key = useAtomValue(proposalKey)
  const [accepted, accept] = useAtom(acceptAndSignOf(key))
  const [returned, reject] = useAtom(rejectAndSignOf(key))
  const keptAccept = useAtomValue(keptAcceptOf(key))
  const keptReturn = useAtomValue(keptReturnOf(key))
  const chosen = useAtomValue(returnReasonChosen)
  const view = signingView({ read, accepted, returned, keptAccept, keptReturn })
  const { answer, pending, recorded, failed, settled, busy } = view
  const acceptNow = () => O.match(pending, { onNone: () => {}, onSome: (one) => accept(one) })
  const rejectAgain = () =>
    O.match(O.all({ one: pending, returnReason: chosen }), {
      onNone: () => {},
      onSome: ({ one, returnReason }) => reject({ pending: one, returnReason })
    })
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{signingWords.title}</PageHeaderTitle>
        </PageHeaderContent>
        {settled ? null : <RulingActions pending={pending} busy={busy} onAccept={acceptNow} />}
      </PageHeader>
      <div className="flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-9">
        <RulingOutcome
          result={accepted}
          done={signingWords.accepted}
          busy={busy}
          resends={view.resendsAccept}
          onRetry={acceptNow}
        />
        <RulingOutcome
          result={returned}
          done={signingWords.returned}
          busy={busy}
          resends={view.resendsReturn}
          onRetry={rejectAgain}
        />
        {recorded ? null : <SigningBody failed={failed} answer={answer} pending={pending} onRetry={readAgain} />}
      </div>
    </div>
  )
}
