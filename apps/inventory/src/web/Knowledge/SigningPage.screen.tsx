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
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { PageHeader, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { RulingActions, RulingOutcome } from "./Ruling.component.tsx"
import { acceptAndSign, pendingProposal, rejectAndSign, returnReasonChosen } from "./Signing.atoms.ts"
import { signingWords } from "./Signing.data.ts"
import { SigningBody } from "./SigningBody.component.tsx"
import type { RulingRecorded } from "./values/RulingRecorded.value.ts"

/**
 * What the page shows, from the read and the two rulings: the answer and its pending claim, whether a ruling was
 * recorded, the read's failure, and whether nothing is left to sign.
 */
const signingView = ({
  read,
  accepted,
  returned
}: {
  readonly read: AsyncResult.AsyncResult<PendingProposalAnswer, unknown>
  readonly accepted: AsyncResult.AsyncResult<RulingRecorded, unknown>
  readonly returned: AsyncResult.AsyncResult<RulingRecorded, unknown>
}) => {
  const answer = AsyncResult.value(read)
  const recorded = AsyncResult.isSuccess(accepted) || AsyncResult.isSuccess(returned)
  const failed = AsyncResult.isFailure(read) && !read.waiting ? failureOf(read.cause) : O.none()
  return {
    answer,
    pending: O.flatMap(answer, O.liftPredicate(PendingProposalAnswer.guards.Pending)),
    recorded,
    failed,
    settled: recorded || O.isSome(failed) || O.exists(answer, PendingProposalAnswer.guards.NotPending)
  }
}

/**
 * The signing page: the proposal its address names, what a ruling on it signs, and the two rulings. Loading says so
 * with both buttons disabled; a proposal no longer waiting says so with none; a failed read says why with Try again.
 *
 * @category constructors
 */
export function SigningPage() {
  const read = useAtomValue(pendingProposal)
  const readAgain = useAtomRefresh(pendingProposal)
  const [accepted, accept] = useAtom(acceptAndSign)
  const [returned, reject] = useAtom(rejectAndSign)
  const chosen = useAtomValue(returnReasonChosen)
  const { answer, pending, recorded, failed, settled } = signingView({ read, accepted, returned })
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
        {settled ? null : (
          <RulingActions pending={pending} busy={accepted.waiting || returned.waiting} onAccept={acceptNow} />
        )}
      </PageHeader>
      <div className="flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-9">
        <RulingOutcome result={accepted} done={signingWords.accepted} onRetry={acceptNow} />
        <RulingOutcome result={returned} done={signingWords.returned} onRetry={rejectAgain} />
        {recorded ? null : <SigningBody failed={failed} answer={answer} pending={pending} onRetry={readAgain} />}
      </div>
    </div>
  )
}
