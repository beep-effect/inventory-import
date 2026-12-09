/**
 * The device approval page. A member enters the code a device showed, or opens the address that already carries it,
 * then approves or denies reading this organization's items.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ReactNode } from "react"

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Input } from "@inventory/ui/components/input"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { decideDevice, deviceReview, draftCode, requestedCode, submittedCode } from "./Device.atoms.ts"
import { deviceWords } from "./Device.data.ts"

const reviewLine = (review: AsyncResult.AsyncResult<O.Option<{ readonly name: string }>, string>): ReactNode => {
  if (AsyncResult.isFailure(review)) return (
      <p className="text-sm text-destructive">
        {review.pipe(AsyncResult.error, O.getOrElse(() => deviceWords.unreadable))}
      </p>
    )
  if (!AsyncResult.isSuccess(review) || review.waiting)
    return <Skeleton className="h-6 w-40" aria-label="Loading the code" />
  if (O.isNone(review.value)) return <p>{deviceWords.missing}</p>
  return (
    <p>
      <span className="font-semibold">{review.value.value.name}</span> is asking to read the items of this organization.
    </p>
  )
}

/**
 * Approve or deny the user code for a device that wants to read this organization's items.
 *
 * @category constructors
 */
export function DeviceApproval() {
  const code = useAtomValue(requestedCode)
  const review = useAtomValue(deviceReview)
  const decision = useAtomValue(decideDevice)
  const [draft, setDraft] = useAtom(draftCode)
  const submit = useAtomSet(submittedCode)
  const decide = useAtomSet(decideDevice)
  const pending =
    AsyncResult.isSuccess(review) &&
    !review.waiting &&
    O.isSome(review.value) &&
    review.value.value.status === "pending"
  const saving = AsyncResult.isSuccess(decision) && decision.waiting
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">{deviceWords.title}</h1>
        </CardTitle>
        <CardDescription>{deviceWords.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {reviewLine(review)}
        {code.length === 0 ? (
          <Input
            aria-label={deviceWords.codeLabel}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
        ) : null}
        {AsyncResult.isSuccess(decision) && !decision.waiting ? <p>{decision.value}</p> : null}
        {AsyncResult.isFailure(decision) ? (
          <p className="text-sm text-destructive">
            {decision.pipe(AsyncResult.error, O.getOrElse(() => deviceWords.unsaved))}
          </p>
        ) : null}
      </CardContent>
      <CardFooter className="justify-end gap-2">
        {code.length === 0 ? (
          <Button type="button" disabled={draft.length === 0} onClick={() => submit(draft)}>
            {deviceWords.continue}
          </Button>
        ) : null}
        {pending ? (
          <Button type="button" variant="outline" disabled={saving} onClick={() => decide(false)}>
            {deviceWords.deny}
          </Button>
        ) : null}
        {pending ? (
          <Button type="button" disabled={saving} onClick={() => decide(true)}>
            {deviceWords.approve}
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  )
}
