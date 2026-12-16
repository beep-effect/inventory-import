/**
 * Who is in the organization and with what role. An admin adds people, changes roles and removes members here. The
 * one thing a reader must not break: a role change and a removal show at once and are put back, with the server's
 * reason, when the server refuses (an organization keeps an admin); adding a person is not optimistic, since only the
 * server knows whose email it is.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { hasRole } from "@inventory/kernel/Role"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { AddPersonDialog } from "./AddPerson.component.tsx"
import { GroupsPanel } from "./Groups.component.tsx"
import { HeldDirectoryChangesPanel } from "./HeldDirectoryChanges.component.tsx"
import { people, peoplePage, peopleWritePath, refreshAfterAdd, remove, setRole } from "./People.atoms.ts"
import { readFailure } from "./People.rules.ts"
import { PeopleList } from "./PeopleList.component.tsx"

/** The line under the title once the list is read: the organization and how many people it has. */
const headerLine = (input: {
  readonly who: O.Option<{ readonly organizationName: string }>
  readonly data: O.Option<ReadonlyArray<unknown>>
}) =>
  O.all({ actor: input.who, data: input.data }).pipe(
    O.map(({ actor, data }) => `${actor.organizationName} · ${data.length} ${data.length === 1 ? "person" : "people"}`)
  )

/** What the header's line is read from: the signed-in member, the list once read, and its read's failure. */
interface PeopleCountProps {
  readonly who: O.Option<{ readonly organizationName: string }>
  readonly data: O.Option<ReadonlyArray<unknown>>
  readonly error: O.Option<unknown>
}

/** The organization and how many people it has; still loading unless the read failed, which the page says below. */
function PeopleCount({ who, data, error }: PeopleCountProps) {
  return O.match(headerLine({ who, data }), {
    onSome: (line) => <PageHeaderLine>{line}</PageHeaderLine>,
    onNone: () => O.match(error, { onSome: () => null, onNone: () => <PageHeaderLine loading /> })
  })
}

/** Who is in the organization and with what role. An admin adds people, changes roles and removes members here.
 *
 * @category constructors
 */
export function PeoplePage() {
  useAtomMount(peoplePage)
  const who = useAtomValue(signedIn)
  const admin = O.exists(who, (member) => hasRole(member.role, "admin"))
  const list = useAtomValue(people)
  const writer = useAtomValue(peopleWritePath)
  const canAdd = admin && O.isSome(writer)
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
          <PageHeaderTitle>People</PageHeaderTitle>
          <PeopleCount who={who} data={data} error={error} />
        </PageHeaderContent>
        {canAdd ? (
          <PageHeaderActions>
            <AddPersonDialog />
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      {admin ? (
        <>
          <HeldDirectoryChangesPanel />
          <PeopleList admin />
          <GroupsPanel />
        </>
      ) : (
        <PeopleList admin={false} />
      )}
    </div>
  )
}
