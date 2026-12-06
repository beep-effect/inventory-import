/**
 * The authorization step. It names the registered client and the one scope, and offers Allow and Deny. Deny is how a
 * person withholds a token.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { consentClientName, decideConsent } from "./Consent.atoms.ts"

const failureLine = (failure: { readonly error: O.Option<string>; readonly fallback: string }): React.ReactNode => (
  <p className="text-sm text-destructive">
    {O.match(failure.error, {
      onNone: () => failure.fallback,
      onSome: (sentence) => <>{sentence}</>
    })}
  </p>
)

const clientLine = (name: AsyncResult.AsyncResult<O.Option<string>, string>): React.ReactNode => {
  if (AsyncResult.isFailure(name))
    return failureLine({ error: AsyncResult.error(name), fallback: "This client could not be read." })
  if (!AsyncResult.isSuccess(name) || name.waiting)
    return <Skeleton className="h-6 w-40" aria-label="Loading the client" />
  return (
    <p>
      <span className="font-semibold">
        {O.match(name.value, {
          onNone: () => "This application",
          onSome: (registered) => <>{registered}</>
        })}
      </span>{" "}
      is asking to read the items of this organization.
    </p>
  )
}

/**
 * Allow or deny the read-only items grant for the client on this address.
 *
 * @category constructors
 */
export function Consent() {
  const name = useAtomValue(consentClientName)
  const decision = useAtomValue(decideConsent)
  const decide = useAtomSet(decideConsent)
  const saving = AsyncResult.isSuccess(decision) && decision.waiting
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">Allow access</h1>
        </CardTitle>
        <CardDescription>This grants one scope. You can revoke it later.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {clientLine(name)}
          {AsyncResult.isFailure(decision)
            ? failureLine({ error: AsyncResult.error(decision), fallback: "The choice could not be saved." })
            : null}
        </div>
      </CardContent>
      <CardFooter>
        <div className="flex w-full justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => decide(false)}>
            Deny
          </Button>
          <Button type="button" disabled={saving} onClick={() => decide(true)}>
            Allow
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}
