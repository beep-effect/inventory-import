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
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { hasRole } from "@inventory/kernel/Role"
import { ListTable } from "@inventory/ui/ListTable.component"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { AddPersonDialog } from "./AddPerson.component.tsx"
import { GroupsPanel } from "./Groups.component.tsx"
import { people, peopleRows, remove, setRole } from "./People.atoms.ts"
import { peopleColumns } from "./PeopleTable.atoms.ts"

/** Who is in the organization and with what role. An admin adds people, changes roles and removes members here.
 *
 * @category constructors
 */
export function PeoplePage() {
  const who = useAtomValue(signedIn)
  const admin = O.exists(who, (member) => hasRole(member.role, "admin"))
  const list = useAtomValue(people)
  const askAgain = useAtomRefresh(people)
  // The two writes the list's cells make are mounted while the page is, so one under way is not let go.
  useAtomMount(setRole)
  useAtomMount(remove)
  const columns = useAtomValue(peopleColumns)
  const data = AsyncResult.value(list)
  const error = AsyncResult.isFailure(list) && !list.waiting ? failureOf(list.cause) : O.none()
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>People</PageHeaderTitle>
          {O.match(
            O.map(
              O.all({ actor: who, data }),
              ({ actor, data }) =>
                `${actor.organizationName} · ${data.length} ${data.length === 1 ? "person" : "people"}`
            ),
            {
              onSome: (line) => <PageHeaderLine>{line}</PageHeaderLine>,
              onNone: () => (O.isNone(error) ? <PageHeaderLine loading /> : null)
            }
          )}
        </PageHeaderContent>
        {admin ? (
          <PageHeaderActions>
            <AddPersonDialog />
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      {O.match(error, {
        onSome: (error) => (
          <div className="px-4 sm:px-9">
            <Alert variant="destructive">
              <AlertTitle>The people could not be loaded</AlertTitle>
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
          O.match(data, {
            onNone: () => (
              <TableSkeleton
                caption="People in the organization"
                columns={A.map(columns, (column) => ({
                  label: O.some(column.label),
                  ...R.getSomes({ width: column.width })
                }))}
              />
            ),
            onSome: () => (
              <ListTable
                caption="People in the organization"
                searchLabel="Search people"
                columns={peopleColumns}
                rows={peopleRows}
                rowKey={({ person }) => person.memberId}
                empty="Nobody is here yet."
                updating={list.waiting}
                urlState
              />
            )
          })
      })}
      {admin ? <GroupsPanel /> : null}
    </div>
  )
}
