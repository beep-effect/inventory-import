/**
 * The device approval page. A member enters the code a device showed, or opens the address that already carries it,
 * then approves or denies reading this organization's items.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Input } from "@inventory/ui/components/input"
import { Skeleton } from "@inventory/ui/components/skeleton"

import type { DeviceReview } from "./Device.atoms.ts"
import { decideDevice, devicePending, deviceReview, draftCode, requestedCode, submittedCode } from "./Device.atoms.ts"
import { deviceWords } from "./Device.data.ts"

const failureLine = (failure: { readonly error: O.Option<string>; readonly fallback: string }): React.ReactNode => (
  <p className="text-sm text-destructive">
    {O.match(failure.error, {
      onNone: () => failure.fallback,
      onSome: (sentence) => <>{sentence}</>
    })}
  </p>
)

const reviewLine = (review: AsyncResult.AsyncResult<O.Option<DeviceReview>, string>): React.ReactNode => {
  if (AsyncResult.isFailure(review))
    return failureLine({ error: AsyncResult.error(review), fallback: deviceWords.unreadable })
  if (!AsyncResult.isSuccess(review) || review.waiting)
    return <Skeleton className="h-6 w-40" aria-label="Loading the code" />
  if (O.isNone(review.value)) return <p>{deviceWords.missing}</p>
  return (
    <p>
      <span className="font-semibold">
        {O.match(review.value.value.name, {
          onNone: () => deviceWords.unnamed,
          onSome: (name) => <>{name}</>
        })}
      </span>{" "}
      is asking to read the items of this organization.
    </p>
  )
}

const decisionLine = (decision: AsyncResult.AsyncResult<string, string>): React.ReactNode => {
  if (AsyncResult.isFailure(decision))
    return failureLine({ error: AsyncResult.error(decision), fallback: deviceWords.unsaved })
  if (AsyncResult.isSuccess(decision) && !decision.waiting) return <p>{decision.value}</p>
  return null
}

/**
 * Approve or deny the user code for a device that wants to read this organization's items.
 *
 * @category constructors
 */
export function Device() {
  const code = useAtomValue(requestedCode)
  const review = useAtomValue(deviceReview)
  const pending = useAtomValue(devicePending)
  const decision = useAtomValue(decideDevice)
  const [draft, setDraft] = useAtom(draftCode)
  const submit = useAtomSet(submittedCode)
  const decide = useAtomSet(decideDevice)
  const saving = AsyncResult.isSuccess(decision) && decision.waiting
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">{deviceWords.title}</h1>
        </CardTitle>
        <CardDescription>{deviceWords.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {reviewLine(review)}
          {O.isNone(code) ? (
            <Input
              aria-label={deviceWords.codeLabel}
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
          ) : null}
          {decisionLine(decision)}
        </div>
      </CardContent>
      <CardFooter>
        <div className="flex w-full justify-end gap-2">
          {O.isNone(code) ? (
            <Button type="button" disabled={Str.isEmpty(draft)} onClick={() => submit(O.some(draft))}>
              {deviceWords.continue}
            </Button>
          ) : null}
          {pending ? (
            <>
              <Button type="button" variant="outline" disabled={saving} onClick={() => decide(false)}>
                {deviceWords.deny}
              </Button>
              <Button type="button" disabled={saving} onClick={() => decide(true)}>
                {deviceWords.approve}
              </Button>
            </>
          ) : null}
        </div>
      </CardFooter>
    </Card>
  )
}
