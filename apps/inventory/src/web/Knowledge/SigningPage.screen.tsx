/**
 * Lets an admin read one pending proposal and sign a ruling on it with one passkey touch. The one thing a reader must
 * not break: nothing is sent before the person presses, and every ruling is signed by the passkey over the digest the
 * page shows.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { authorshipBook } from "@inventory/knowledge-contract/Authorship.catalog"
import { probeAnswerBook } from "@inventory/knowledge-contract/ProbeAnswer.catalog"
import { reasonBook } from "@inventory/knowledge-contract/Reason.catalog"
import { returnReasonBook } from "@inventory/knowledge-contract/ReturnReason.catalog"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Code } from "@inventory/ui/Code.component"
import { PageHeader, PageHeaderActions, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { StatusPill } from "@inventory/ui/StatusPill.component"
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
import { Empty, EmptyHeader, EmptyTitle } from "@inventory/ui/components/empty"
import { Label } from "@inventory/ui/components/label"
import { Radio, RadioGroup } from "@inventory/ui/components/radio"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

import { acceptAndSign, pendingProposal, rejectAndSign, returnOpen, returnReasonChosen } from "./Signing.atoms.ts"
import { signingWords } from "./Signing.data.ts"
import {
  authorshipTone,
  claimSentence,
  pointerText,
  probeText,
  probeTone,
  shortened,
  signingRefusal
} from "./Signing.rules.ts"
import type { RulingRecorded } from "./values/RulingRecorded.value.ts"

/** A failure of this page in the person's words, the page's own refusals first. */
const said = (failure: unknown) => sayError(failure, { fields: {}, refusal: signingRefusal })

/** The two buttons of the page, drawn disabled while the proposal loads or a ruling is out. */
function RulingActions(props: {
  readonly pending: O.Option<PendingProposalAnswer.Pending>
  readonly busy: boolean
  readonly onAccept: () => void
}) {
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

/** Asks why the proposal goes back, then signs the return. */
function ReturnDialog(props: { readonly pending: PendingProposalAnswer.Pending; readonly busy: boolean }) {
  const [open, setOpen] = useAtom(returnOpen)
  const [chosen, choose] = useAtom(returnReasonChosen)
  const reject = useAtomSet(rejectAndSign)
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

/** What a signed ruling came to: nothing yet, out, recorded, or not recorded with Try again. */
function RulingOutcome(props: {
  readonly result: AsyncResult.AsyncResult<RulingRecorded, unknown>
  readonly done: string
  readonly onRetry: () => void
}) {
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
          const words = said(failure)
          return (
            <Alert variant="destructive">
              <AlertTitle>{words.title}</AlertTitle>
              <AlertDescription>
                {words.sentence}
                <ReferenceLine reference={words.reference} />
                <Button variant="outline" size="sm" onClick={props.onRetry}>
                  {signingWords.tryAgain}
                </Button>
              </AlertDescription>
            </Alert>
          )
        }
      })
  })
}

/** The claim as the ruling signs it, its sources and its recorded checks. */
function PendingClaim(props: { readonly pending: PendingProposalAnswer.Pending }) {
  const { pending } = props
  const words = useAtomValue(readerWording)
  const { moment } = useAtomValue(readerFormatters)
  const sentence = claimSentence({
    pending,
    reason: words.say(reasonBook)(pending.reason),
    from: moment(pending.validFrom)
  })
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-base">{sentence}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            {signingWords.accept}: <Code>{shortened(pending.accept.digest)}</Code>
          </span>
          <span>
            {signingWords.rejectConfirm}: <Code>{shortened(pending.reject.digest)}</Code>
          </span>
        </p>
      </div>
      {pending.independent ? null : (
        <Alert>
          <AlertTitle>{signingWords.noIndependent.title}</AlertTitle>
          <AlertDescription>{signingWords.noIndependent.sentence}</AlertDescription>
        </Alert>
      )}
      <section className="flex flex-col gap-2" aria-label={signingWords.sources}>
        <h2 className="text-sm font-medium">{signingWords.sources}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{signingWords.sources}</TableHead>
              <TableHead>{signingWords.digest}</TableHead>
              <TableHead>{signingWords.writtenBy}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {A.map(pending.support, (source, at) => (
              <TableRow key={at}>
                <TableCell className="whitespace-normal">{pointerText(source.pointer)}</TableCell>
                <TableCell>
                  {O.match(source.digest, {
                    onNone: () => <span className="text-muted-foreground">{signingWords.noDigest}</span>,
                    onSome: (digest) => <Code>{shortened(digest)}</Code>
                  })}
                </TableCell>
                <TableCell>
                  <StatusPill tone={authorshipTone(source.authorship)}>
                    {words.say(authorshipBook)(source.authorship)}
                  </StatusPill>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <section className="flex flex-col gap-2" aria-label={signingWords.checks}>
        <h2 className="text-sm font-medium">{signingWords.checks}</h2>
        {A.isReadonlyArrayEmpty(pending.probes) ? (
          <p className="text-sm text-muted-foreground">{signingWords.noChecks}</p>
        ) : (
          <Table>
            <TableBody>
              {A.map(pending.probes, (result, at) => (
                <TableRow key={at}>
                  <TableCell className="whitespace-normal">{probeText(result.probe)}</TableCell>
                  <TableCell>
                    <StatusPill tone={probeTone(result.answer)}>{words.say(probeAnswerBook)(result.answer)}</StatusPill>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <time dateTime={DateTime.formatIso(result.at)}>{moment(result.at)}</time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}

/** What the page shows while the proposal loads: the words, and placeholders where the claim will be. */
function SigningLoading() {
  return (
    <div className="flex flex-col gap-3" role="status">
      <p className="text-sm text-muted-foreground">{signingWords.loading}</p>
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  )
}

/** A proposal no longer waiting for a ruling. */
function NoLongerPending() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{signingWords.notPending}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  )
}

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

/** The proposal as read: loading, failed, no longer waiting, or the claim to sign. */
function SigningBody(props: {
  readonly failed: O.Option<unknown>
  readonly answer: O.Option<PendingProposalAnswer>
  readonly pending: O.Option<PendingProposalAnswer.Pending>
  readonly onRetry: () => void
}) {
  if (O.isSome(props.failed)) {
    const words = said(props.failed.value)
    return (
      <ReadFailed
        title={signingWords.readFailed}
        sentence={words.sentence}
        reference={words.reference}
        onRetry={props.onRetry}
      />
    )
  }
  if (O.isNone(props.answer)) return <SigningLoading />
  return O.match(props.pending, {
    onNone: () => <NoLongerPending />,
    onSome: (one) => <PendingClaim pending={one} />
  })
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
