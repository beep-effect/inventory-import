/**
 * The two rulings of the signing page: Accept and sign, Return with its reason, and what a signed ruling came to. The
 * one thing a reader must not break: nothing is sent before the person presses, and a return is sent only with a
 * reason chosen.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerWording } from "@inventory/client/Reader.atoms"
import { failureOf } from "@inventory/client/SayError.rules"
import { returnReasonBook } from "@inventory/knowledge-contract/ReturnReason.catalog"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { PageHeaderActions } from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"
import { Label } from "@inventory/ui/components/label"
import { Radio, RadioGroup } from "@inventory/ui/components/radio"

import { proposalKey, rejectAndSignOf, returnOpen, returnReasonChosen } from "./Signing.atoms.ts"
import { signingWords } from "./Signing.data.ts"
import { signingFailureSaid } from "./Signing.rules.ts"
import type { RulingRecorded } from "./values/RulingRecorded.value.ts"

/**
 * What `RulingActions` takes: the proposal once it is read, whether a ruling is out, and what Accept does.
 *
 * @category models
 */
type RulingActionsProps = {
  readonly pending: O.Option<PendingProposalAnswer.Pending>
  readonly busy: boolean
  readonly onAccept: () => void
}

/**
 * Lets the person accept the proposal or return it, both disabled while it loads or a ruling is out.
 *
 * @category constructors
 */
export function RulingActions(props: RulingActionsProps) {
  const disabled = props.busy || O.isNone(props.pending)
  return (
    <PageHeaderActions>
      {O.match(props.pending, {
        onNone: () => (
          <Button variant="outline" disabled>
            {signingWords.reject}
          </Button>
        ),
        onSome: (pending) => <ReturnDialog pending={pending} busy={props.busy} />
      })}
      <Button disabled={disabled} onClick={props.onAccept}>
        {signingWords.accept}
      </Button>
    </PageHeaderActions>
  )
}

/** What `ReturnDialog` takes: the proposal to return, and whether a ruling is out. */
type ReturnDialogProps = { readonly pending: PendingProposalAnswer.Pending; readonly busy: boolean }

/** Asks why the proposal goes back, then signs the return. */
function ReturnDialog(props: ReturnDialogProps) {
  const [open, setOpen] = useAtom(returnOpen)
  const [chosen, choose] = useAtom(returnReasonChosen)
  const key = useAtomValue(proposalKey)
  const reject = useAtomSet(rejectAndSignOf(key))
  const say = useAtomValue(readerWording).say(returnReasonBook)
  const sign = () =>
    O.match(chosen, {
      onNone: () => {},
      onSome: (returnReason) => {
        setOpen(false)
        reject({ pending: props.pending, returnReason })
      }
    })
  return (
    <Dialog open={open} onOpenChange={(next) => setOpen(next)}>
      <DialogTrigger render={<Button variant="outline" disabled={props.busy} />}>{signingWords.reject}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{signingWords.rejectTitle}</DialogTitle>
          <DialogDescription>{signingWords.rejectDescription}</DialogDescription>
        </DialogHeader>
        <RadioGroup
          aria-label={signingWords.rejectReason}
          {...O.match(chosen, { onNone: () => ({ value: null }), onSome: (value) => ({ value }) })}
          onValueChange={(next) => choose(O.filter(O.fromNullOr(next), ReturnReason.is))}
        >
          {A.map(ReturnReason.literals, (reason) => (
            <Label key={reason} className="min-h-8 max-md:min-h-11">
              <Radio value={reason} />
              {say(reason)}
            </Label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {signingWords.cancel}
          </Button>
          <Button disabled={O.isNone(chosen)} onClick={sign}>
            {signingWords.rejectConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * What `RulingOutcome` takes: the signed ruling's result, the words for it recorded, whether either ruling is out,
 * whether Try again sends the ruling already signed (no touch) or signs again, and what Try again does.
 *
 * @category models
 */
type RulingOutcomeProps = {
  readonly result: AsyncResult.AsyncResult<RulingRecorded, unknown>
  readonly done: string
  readonly busy: boolean
  readonly resends: boolean
  readonly onRetry: () => void
}

/**
 * Shows what a signed ruling came to: nothing yet, out, recorded, or not recorded with Try again, which waits while
 * either ruling is out and sends the ruling already signed when one is kept.
 *
 * @category constructors
 */
export function RulingOutcome(props: RulingOutcomeProps) {
  const retry = () => {
    if (!props.busy) props.onRetry()
  }
  return AsyncResult.match(props.result, {
    onInitial: () => null,
    onSuccess: ({ value }) => (
      <Alert>
        <AlertTitle>{props.done}</AlertTitle>
        <AlertDescription>
          {signingWords.publishedAt} {value.head}.
        </AlertDescription>
      </Alert>
    ),
    onFailure: (failed) =>
      O.match(props.result.waiting ? O.none() : failureOf(failed.cause), {
        onNone: () => null,
        onSome: (failure) => {
          const words = signingFailureSaid(failure)
          return (
            <Alert variant="destructive">
              <AlertTitle>{words.title}</AlertTitle>
              <AlertDescription>
                {words.sentence}
                <ReferenceLine reference={words.reference} />
                <Button variant="outline" size="sm" disabled={props.busy} onClick={retry}>
                  {props.resends ? signingWords.sendAgain : signingWords.signAgain}
                </Button>
              </AlertDescription>
            </Alert>
          )
        }
      })
  })
}
