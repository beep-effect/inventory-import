/**
 * One organization's day of model calls as the admin's page shows it: loading, the failure said, or used and left, and
 * below them its past days (`PastDays`). The one thing a reader must not break: the counts are worked out against today's UTC day (`usedOn`, `leftOn`), so after
 * midnight UTC it reads forty left before any call is taken, though the view still holds the day before's count.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf, sayError } from "@inventory/client/SayError.rules"
import type { Member } from "@inventory/kernel/Member"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { leftOn, usedOn } from "@inventory/usage-domain/Allowance/AllowanceLeft.rules"

import { allowanceDaysOf, allowanceTodayOf, today } from "./ModelCalls.atoms.ts"
import { PastDays } from "./PastDays.component.tsx"

/**
 * What `ModelCalls` takes: the signed-in member, whose organization's day it shows.
 *
 * @category models
 */
export type ModelCallsProps = { readonly member: Member }

/**
 * The page's header, then its two counts, a skeleton of them while they load, or the failure with Try again, then the
 * past days.
 *
 * @category constructors
 */
export function ModelCalls(props: ModelCallsProps) {
  const watched = allowanceTodayOf(props.member.organizationId)
  const read = useAtomValue(watched)
  const todayRead = useAtomValue(today)
  const askAgain = useAtomRefresh(watched)
  const days = allowanceDaysOf(props.member.organizationId)
  const daysRead = useAtomValue(days)
  const askDaysAgain = useAtomRefresh(days)
  const both = AsyncResult.all({ state: read, day: todayRead })
  const error = AsyncResult.isFailure(both) && !both.waiting ? failureOf(both.cause) : O.none()
  // No call yet is none used and the whole day left; a count of an earlier day is read against today.
  const counts = both.pipe(
    AsyncResult.value,
    O.map(({ state, day }) => ({
      used: O.match(state, { onNone: () => 0, onSome: usedOn(day) }),
      left: O.match(state, { onNone: () => dailyModelCalls, onSome: leftOn(day) })
    }))
  )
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
          <ReadFailed
            title="The day's model calls could not be read"
            sentence={sayError(error, { fields: {} }).sentence}
            reference={sayError(error, { fields: {} }).reference}
            onRetry={askAgain}
          />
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
      <PastDays read={daysRead} onRetry={askDaysAgain} />
    </div>
  )
}
