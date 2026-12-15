/**
 * The past days of "Model calls today": each closed UTC day of the organization's model calls and how many it used,
 * newest first, below today's count. The one thing a reader must not break: a day is shown as the UTC day it was, never
 * moved to the reader's own zone, since the allowance counts days in UTC.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@inventory/ui/components/empty"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"
import type { AllowanceDaysState } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { daysKept } from "@inventory/usage-domain/Allowance/AllowanceDays.view"

/**
 * What `PastDays` takes: the organization's past days as the page reads them (none before a day has closed), and how
 * to read them again after a failure.
 *
 * @category models
 */
export type PastDaysProps = {
  readonly read: AsyncResult.AsyncResult<O.Option<AllowanceDaysState>, unknown>
  readonly onRetry: () => void
}

/**
 * The section's heading and its grey line, then the days as a table, a skeleton of it while they load, a sentence
 * when no day has closed yet, or the failure with Try again.
 *
 * @category constructors
 */
export function PastDays(props: PastDaysProps) {
  const error = AsyncResult.isFailure(props.read) && !props.read.waiting ? failureOf(props.read.cause) : O.none()
  // No day closed yet, and a history with no day in it, both read as nothing to list.
  const listed = props.read.pipe(
    AsyncResult.value,
    O.map(
      O.flatMap((state) => O.map(O.liftPredicate(state.days, A.isReadonlyArrayNonEmpty), (days) => A.reverse(days)))
    )
  )
  return (
    <section aria-labelledby="past-days" className="flex flex-col gap-3 pt-8">
      <div className="px-4 sm:px-9">
        <h2 id="past-days" className="text-base font-semibold">
          Past days
        </h2>
        <p className="text-sm text-muted-foreground">{`The last ${daysKept} days with model calls, newest first, each ending at midnight UTC.`}</p>
      </div>
      {O.match(error, {
        onSome: (failure) => {
          const said = sayError(failure, { fields: {} })
          return (
            <ReadFailed
              title="The past days could not be read"
              sentence={said.sentence}
              reference={said.reference}
              onRetry={props.onRetry}
            />
          )
        },
        onNone: () =>
          O.match(listed, {
            onNone: () => (
              <div className="flex flex-col gap-2 px-4 sm:px-9">
                <Skeleton className="h-9 w-full max-w-md" />
                <Skeleton className="h-9 w-full max-w-md" />
                <Skeleton className="h-9 w-full max-w-md" />
              </div>
            ),
            onSome: O.match({
              onNone: () => (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>No past days yet</EmptyTitle>
                    <EmptyDescription>
                      A day with model calls is listed here once it ends at midnight UTC.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ),
              onSome: (days) => (
                <div className="max-w-md px-4 sm:px-9">
                  <Table aria-label="Model calls of each past day">
                    <TableHeader>
                      <TableRow variant="still">
                        <TableHead>Day</TableHead>
                        <TableHead className="text-right">Used</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {A.map(days, (closed) => (
                        <TableRow key={DateTime.formatIsoDateUtc(closed.day)}>
                          <TableCell>
                            {DateTime.formatUtc(closed.day, {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              year: "numeric"
                            })}
                          </TableCell>
                          <TableCell>
                            <span className="block text-right tabular-nums">{closed.calls}</span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )
            })
          })
      })}
    </section>
  )
}
