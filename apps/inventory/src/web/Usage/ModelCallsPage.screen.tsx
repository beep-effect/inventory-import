/**
 * The admin's page "Model calls today": how many of the organization's forty model calls a UTC day are used and how
 * many are left, live, before a feature falls back to its rules. The one thing a reader must not break: the counts
 * are worked out against today's UTC day (`usedOn`, `leftOn`), so after midnight UTC the page reads forty left before
 * any call is taken, though the view still holds the day before's count.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { actor as signedIn } from "@inventory/access-web/Session/Session.atoms"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import type { Member } from "@inventory/kernel/Member"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { leftOn, usedOn } from "@inventory/usage-domain/Allowance/AllowanceLeft.rules"

import { allowanceTodayOf, today } from "./ModelCalls.atoms.ts"
import { ModelCallsSkeleton } from "./ModelCallsSkeleton.component.tsx"

/**
 * The page for the signed-in member's organization: its skeleton until who is signed in is known.
 *
 * @category constructors
 */
export function ModelCallsPage() {
  const who = useAtomValue(signedIn)
  return O.match(who, {
    onNone: () => <ModelCallsSkeleton />,
    onSome: (member) => <ModelCallsOf member={member} />
  })
}

/** One organization's day of model calls: loading, the refusal or failure said, or used and left. */
function ModelCallsOf(props: { readonly member: Member }) {
  const watched = allowanceTodayOf(props.member.organizationId)
  const read = useAtomValue(watched)
  const todayRead = useAtomValue(today)
  const askAgain = useAtomRefresh(watched)
  const both = AsyncResult.all({ state: read, day: todayRead })
  const error = AsyncResult.isFailure(both) && !both.waiting ? failureOf(both.cause) : O.none()
  // No call yet is none used and the whole day left; a count of an earlier day is read against today.
  const counts = O.map(AsyncResult.value(both), ({ state, day }) => ({
    used: O.match(state, { onNone: () => 0, onSome: usedOn(day) }),
    left: O.match(state, { onNone: () => dailyModelCalls, onSome: leftOn(day) })
  }))
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Model calls today</PageHeaderTitle>
          <PageHeaderLine>{`${props.member.organizationName} · ${dailyModelCalls} a day, back at midnight UTC`}</PageHeaderLine>
        </PageHeaderContent>
      </PageHeader>
      {O.match(error, {
        onSome: (error) => (
          <div className="px-4 sm:px-9">
            <Alert variant="destructive">
              <AlertTitle>The day's model calls could not be read</AlertTitle>
              <AlertDescription>
                {sayError(error, { fields: {} }).sentence}
                <ReferenceLine reference={sayError(error, { fields: {} }).reference} />
                <Button variant="outline" size="sm" onClick={askAgain}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        ),
        onNone: () =>
          O.match(counts, {
            onNone: () => (
              <div className="flex gap-12 px-4 sm:px-9">
                <Skeleton className="h-16 w-28" />
                <Skeleton className="h-16 w-28" />
              </div>
            ),
            onSome: ({ used, left }) => (
              <dl className="flex gap-12 px-4 sm:px-9">
                <div>
                  <dt className="text-sm text-muted-foreground">Used</dt>
                  <dd className="text-3xl font-semibold tabular-nums">{used}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Left</dt>
                  <dd className="text-3xl font-semibold tabular-nums">{left}</dd>
                </div>
              </dl>
            )
          })
      })}
    </div>
  )
}
