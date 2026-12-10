/**
 * The device approval page. A member enters the code a device showed, or opens the address that already carries it,
 * then approves or denies reading this organization's items.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Input } from "@inventory/ui/components/input"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { FailureLine } from "../Access/FailureLine.component.tsx"
import type { DeviceReview } from "./Device.atoms.ts"
import { decideDevice, deviceReview, draftCode, requestedCode } from "./Device.atoms.ts"
import { deviceWords } from "./Device.data.ts"
import { DeviceActions } from "./DeviceActions.component.tsx"

const readLine = (read: O.Option<DeviceReview>): React.ReactNode =>
  O.match(read, {
    onNone: () => <p>{deviceWords.missing}</p>,
    onSome: (found) => (
      <p>
        <span className="font-semibold">
          {O.match(found.name, {
            onNone: () => deviceWords.unnamed,
            onSome: (name) => <>{name}</>
          })}
        </span>{" "}
        is asking to read the items of this organization.
      </p>
    )
  })

const reviewLine = (review: AsyncResult.AsyncResult<O.Option<DeviceReview>, string>): React.ReactNode =>
  AsyncResult.match(review, {
    onInitial: () => <Skeleton className="h-6 w-40" aria-label="Loading the code" />,
    onFailure: (failure) => <FailureLine error={AsyncResult.error(failure)} fallback={deviceWords.unreadable} />,
    onSuccess: (success) =>
      success.waiting ? <Skeleton className="h-6 w-40" aria-label="Loading the code" /> : readLine(success.value)
  })

const decisionLine = (decision: AsyncResult.AsyncResult<string, string>): React.ReactNode =>
  AsyncResult.match(decision, {
    onInitial: () => null,
    onFailure: (failure) => <FailureLine error={AsyncResult.error(failure)} fallback={deviceWords.unsaved} />,
    onSuccess: (success) => (success.waiting ? null : <p>{success.value}</p>)
  })

/**
 * Approve or deny the user code for a device that wants to read this organization's items.
 *
 * @category constructors
 */
export function Device() {
  const code = useAtomValue(requestedCode)
  const review = useAtomValue(deviceReview)
  const decision = useAtomValue(decideDevice)
  const [draft, setDraft] = useAtom(draftCode)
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
          <DeviceActions />
        </div>
      </CardFooter>
    </Card>
  )
}
