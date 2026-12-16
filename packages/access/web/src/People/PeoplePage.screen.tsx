/**
 * Who is in the organization and with what role. An admin adds people, changes roles and removes members here. The
 * one thing a reader must not break: a role change and a removal show at once and are put back, with the server's
 * reason, when the server refuses (an organization keeps an admin); adding a person is not optimistic, since only the
 * server knows whose email it is.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { ColumnPin } from "@beep/table-schema/TableView"

import type { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
import type { DisplayColumn } from "@inventory/data-table/HeldTable.rules"
import { hasRole } from "@inventory/kernel/Role"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { AddPersonDialog } from "./AddPerson.component.tsx"
import { GroupsPanel } from "./Groups.component.tsx"
import { people, peoplePage, peopleWritePath, refreshAfterAdd, remove, setRole } from "./People.atoms.ts"
import { adminPeopleBinding, peopleBinding } from "./PeopleTable.atoms.ts"
import { peopleTable } from "./PeopleTable.data.ts"

/**
 * The columns the skeleton draws while the list loads, in the places the table draws them: the name, the columns held
 * at the start (the email), the rest of the row's, then those held at the end (Remove). None when the table cannot be
 * read.
 */
const skeletonColumns = (binding: typeof peopleBinding) =>
  Result.all({ table: peopleTable, bound: binding }).pipe(
    Result.match({
      onFailure: () => [],
      onSuccess: ({ table, bound }) => {
        const labelled = (display: DisplayColumn<PeopleRow>) => ({
          label: O.some(display.label),
          width: display.width
        })
        const own = A.map(A.zip(table.columns, table.definition.columns), ([column, { opening }]) => ({
          label: O.some(column.label),
          ...R.getSomes({ width: opening.width })
        }))
        return A.flatten([
          A.take(own, 1),
          A.map(
            A.filter(bound.display, (display) => ColumnPin.is.Start(display.pin)),
            labelled
          ),
          A.drop(own, 1),
          A.map(
            A.filter(bound.display, (display) => !ColumnPin.is.Start(display.pin)),
            labelled
          )
        ])
      }
    })
  )

/** The line under the title once the list is read: the organization and how many people it has. */
const headerLine = (input: {
  readonly who: O.Option<{ readonly organizationName: string }>
  readonly data: O.Option<ReadonlyArray<unknown>>
}) =>
  O.all({ actor: input.who, data: input.data }).pipe(
    O.map(({ actor, data }) => `${actor.organizationName} · ${data.length} ${data.length === 1 ? "person" : "people"}`)
  )

/** Who is in the organization and with what role. An admin adds people, changes roles and removes members here.
 *
 * @category constructors
 */
export function PeoplePage() {
  useAtomMount(peoplePage)
  const who = useAtomValue(signedIn)
  const admin = O.exists(who, (member) => hasRole(member.role, "admin"))
  const list = useAtomValue(people)
  const askAgain = useAtomRefresh(people)
  const writer = useAtomValue(peopleWritePath)
  const canAdd = admin && O.isSome(writer)
  // The two writes the list's cells make are mounted while the page is, so one under way is not let go.
  useAtomMount(setRole)
  useAtomMount(remove)
  useAtomMount(refreshAfterAdd)
  const binding = admin ? adminPeopleBinding : peopleBinding
  const data = AsyncResult.value(list)
  const error = AsyncResult.isFailure(list) && !list.waiting ? failureOf(list.cause) : O.none()
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>People</PageHeaderTitle>
          {O.match(headerLine({ who, data }), {
            onSome: (line) => <PageHeaderLine>{line}</PageHeaderLine>,
            // Still loading unless the read failed, which the page says below.
            onNone: () => O.match(error, { onSome: () => null, onNone: () => <PageHeaderLine loading /> })
          })}
        </PageHeaderContent>
        {canAdd ? (
          <PageHeaderActions>
            <AddPersonDialog />
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      {O.match(error, {
        onSome: (error) => (
          <ReadFailed
            title="The people could not be loaded"
            sentence={sayError(error, { fields: {} }).sentence}
            reference={sayError(error, { fields: {} }).reference}
            onRetry={askAgain}
          />
        ),
        onNone: () =>
          O.match(data, {
            onNone: () => <TableSkeleton caption="People in the organization" columns={skeletonColumns(binding)} />,
            onSome: () =>
              Result.match(binding, {
                // The table could not be read from People's row: said, never a guess at a table.
                onFailure: () => <p role="alert">The people table could not be drawn. Reload the page.</p>,
                onSuccess: (bound) => (
                  // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
                  <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
                    <HeldTable
                      key={bound.id}
                      binding={bound}
                      failed={<p role="alert">The people could not be shown. Reload the page.</p>}
                    />
                  </div>
                )
              })
          })
      })}
      {admin ? <GroupsPanel /> : null}
    </div>
  )
}
