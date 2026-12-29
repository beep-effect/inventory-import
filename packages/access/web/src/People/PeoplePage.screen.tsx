/**
 * Who is in the organization and with what role. An admin adds people, changes roles and removes members here.
 * The one thing a reader must not break: a role change and a removal show at once and are put back, with the
 * server's reason, when the server refuses (an organization keeps an admin); adding a person is not optimistic,
 * since only the server knows whose email it is.
 *
 * **Details**
 *
 * In an organization no operator has set up, an admin reads the list and is told why it cannot be changed.
 * {@link setRole} and {@link remove} handle the two optimistic writes. {@link AddPersonDialog} collects the new
 * member's details.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization.tsx

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { hasRole } from "@inventory/kernel/Role"
import { PageHeader, PageHeaderActions, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { AddPersonDialog } from "./AddPerson.component.tsx"
import { peopleDetails, peopleLabels } from "./Groups.atoms.ts"
import { GroupsRoles, GroupsTeams } from "./Groups.component.tsx"
import { people, peoplePage, peopleWritable, refreshAfterAdd, remove, setRole } from "./People.atoms.ts"
import { peopleDetailBook } from "./People.catalog.ts"
import { readFailure } from "./People.rules.ts"
import { PeopleCount } from "./PeopleCount.component.tsx"
import { PeopleList } from "./PeopleList.component.tsx"
import { PeopleViews } from "./PeopleViews.component.tsx"
import { PeopleView } from "./values/PeopleView.value.ts"

const memberView = ({ admin, view }: { readonly admin: boolean; readonly view: PeopleView | undefined }) =>
  admin && PeopleView.is(view) ? view : PeopleView.Enum.people

const showAddPerson = ({
  admin,
  current,
  writable
}: {
  readonly admin: boolean
  readonly current: PeopleView
  readonly writable: boolean
}) => admin && writable && PeopleView.is.people(current)

interface PeoplePageProps {
  readonly view?: PeopleView
  readonly onViewChange?: (view: PeopleView) => void
}

/** Who is in the organization and with what role. An admin adds people through {@link AddPersonDialog} and
 * changes roles or removes members in {@link PeopleList}. Admins can use {@link PeopleViews} to switch to
 * {@link GroupsTeams} or {@link GroupsRoles}. For everyone else, {@link PeopleView} stays on people.
 *
 * @category constructors
 */
export function PeoplePage({ view, onViewChange }: PeoplePageProps) {
  const say = useAtomValue(peopleLabels)
  const detail = useAtomValue(peopleDetails)
  useAtomMount(peoplePage)
  const who = useAtomValue(signedIn)
  const admin = O.exists(who, (member) => hasRole(member.role, "admin"))
  const list = useAtomValue(people)
  const writable = useAtomValue(peopleWritable)
  const current = memberView({ admin, view })
  const canAdd = showAddPerson({ admin, current, writable })
  // The two writes the list's cells make are mounted while the page is, so one under way is not let go.
  useAtomMount(setRole)
  useAtomMount(remove)
  useAtomMount(refreshAfterAdd)
  const data = AsyncResult.value(list)
  const error = readFailure(list)
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{say("People")}</PageHeaderTitle>
          <PeopleCount
            line={O.all({ who, data }).pipe(
              O.map(
                ({ who: member, data: rows }) =>
                  `${member.organizationName} · ${detail(peopleDetailBook.cases.cases.Count.make({ count: rows.length }))}`
              )
            )}
            error={error}
          />
        </PageHeaderContent>
        {canAdd ? (
          <PageHeaderActions>
            <AddPersonDialog />
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      <PeopleViews admin={admin} current={current} onViewChange={onViewChange} />
      {PeopleView.match(current, {
        people: () => <PeopleList admin={admin} />,
        teams: () => <GroupsTeams />,
        roles: () => <GroupsRoles />
      })}
    </div>
  )
}
