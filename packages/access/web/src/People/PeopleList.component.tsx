/**
 * The People page below its header: the list as a {@link HeldTable}, a {@link TableSkeleton} while it loads, or
 * {@link ReadFailed} for a read that failed with a way to ask again.
 * The one thing a reader must not break: a table that cannot be drawn is said,
 * never guessed at.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { ColumnPin } from "@beep/table-schema/TableView"

import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import type { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { sayError } from "@inventory/client/SayError.rules"
import { HeldTable } from "@inventory/data-table/HeldTable.component"
import type { DisplayColumn } from "@inventory/data-table/HeldTable.rules"
import { ReadFailed } from "@inventory/ui/ReadFailed.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"

import { peopleLabels } from "./Groups.atoms.ts"
import { HeldDirectoryChangesPanel } from "./HeldDirectoryChanges.component.tsx"
import { askPeopleAgain, organizationSetUp, people, setUpFailed, setUpUnread } from "./People.atoms.ts"
import { readFailure } from "./People.rules.ts"
import { adminPeopleBinding, peopleBinding } from "./PeopleTable.atoms.ts"
import { peopleTable } from "./PeopleTable.data.ts"

/**
 * The columns {@link TableSkeleton} draws while the list loads, in the places the table draws them: the name, the
 * columns held by {@link ColumnPin} at the start (the email), the rest of the row's, then those held at the end
 * (Remove). None when the table cannot be read.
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
        const own = A.map(A.zip(bound.columns, table.definition.columns), ([column, { opening }]) => ({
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

/** What the list is drawn for: an admin gets Remove. */
interface PeopleListProps {
  readonly admin: boolean
}

/** Why an admin sees no controls: no operator has set up the organization. A development build also names the
 * command that sets one up; a production bundle does not hold that sentence. */
function ReadOnlyLine() {
  const say = useAtomValue(peopleLabels)
  return (
    <p className="px-4 pb-3 text-sm text-muted-foreground sm:px-9">
      {say("ReadOnly")}
      {import.meta.env.DEV ? (
        <>
          {" "}
          To change people on your own machine, start the app with <code className="font-mono">bun run dev</code>.
        </>
      ) : null}
    </p>
  )
}

/** Says to an admin that the page cannot tell whether people can be changed, with a way to ask again. Nothing where the
 * list itself failed: {@link Directory} says that, and its Retry asks for both. */
function SetUpUnread() {
  const say = useAtomValue(peopleLabels)
  const list = useAtomValue(people)
  const unread = useAtomValue(setUpFailed)
  const askAgain = useAtomSet(askPeopleAgain)
  if (list.pipe(readFailure, O.isSome)) return null
  return unread.pipe(
    O.map((error) => sayError(error, { fields: {} })),
    O.match({
      onNone: () => null,
      onSome: ({ sentence, reference }) => (
        <div className="pb-3">
          <ReadFailed title={say("SetUpFailed")} sentence={sentence} reference={reference} onRetry={askAgain} />
        </div>
      )
    })
  )
}

/** The people of the organization, drawn for an admin with Remove ({@link adminPeopleBinding}) and for anyone else
 * without it ({@link peopleBinding}). Admins also see {@link HeldDirectoryChangesPanel} above the list. Where no
 * operator has set up the organization ({@link OrganizationSetUp}), an admin reads the same list as anyone else under
 * a line that says why. Where that could not be read, an admin reads the same list under a notice with Try again.
 *
 * @category constructors
 */
export function PeopleList({ admin }: PeopleListProps) {
  const readOnly = O.exists(useAtomValue(organizationSetUp), OrganizationSetUp.guards.NotSetUp)
  const unread = useAtomValue(setUpUnread)
  return (
    <>
      {admin && readOnly ? <ReadOnlyLine /> : null}
      {admin ? <SetUpUnread /> : null}
      {admin ? <HeldDirectoryChangesPanel /> : null}
      <Directory admin={admin && !readOnly && !unread} />
    </>
  )
}

function Directory({ admin }: PeopleListProps) {
  const say = useAtomValue(peopleLabels)
  const list = useAtomValue(people)
  const askAgain = useAtomSet(askPeopleAgain)
  const columnLabel = (property: string) => {
    if (property === "name") return say("Name")
    if (property === "email") return say("Email")
    if (property === "joined") return say("Joined")
    return say("Role")
  }
  const binding = Result.map(admin ? adminPeopleBinding : peopleBinding, (bound) => ({
    ...bound,
    label: say("PeopleCaption"),
    columns: A.map(bound.columns, (column) => ({ ...column, label: columnLabel(column.property.name) })),
    display: A.map(bound.display, (column) => ({ ...column, label: say("Remove") })),
    words: {
      noun: { one: say("Person"), many: say("PeopleNoun") },
      search: say("SearchPeople"),
      noneMatch: say("Nothing"),
      noneMatchSearch: {
        before: say("SearchBefore"),
        after: say("SearchAfter"),
        withFilters: say("WithFilters"),
        end: "."
      },
      clearSearch: say("ClearSearch"),
      showAll: say("ShowAll"),
      none: say("Nobody")
    }
  }))
  return list.pipe(
    readFailure,
    O.match({
      onSome: (error) => (
        <ReadFailed
          title={say("PeopleFailed")}
          sentence={sayError(error, { fields: {} }).sentence}
          reference={sayError(error, { fields: {} }).reference}
          onRetry={askAgain}
        />
      ),
      onNone: () =>
        list.pipe(
          AsyncResult.value,
          O.match({
            onNone: () => <TableSkeleton caption={say("PeopleCaption")} columns={skeletonColumns(binding)} />,
            onSome: () =>
              Result.match(binding, {
                // The table could not be read from People's row: said, never a guess at a table.
                onFailure: () => <p role="alert">{say("TableFailed")}</p>,
                onSuccess: (bound) => (
                  // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
                  <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9 max-md:[&_[data-slot=input-group]]:min-h-11 max-md:[&_button]:min-h-11 max-md:[&_input]:min-h-11">
                    <HeldTable key={bound.id} binding={bound} failed={<p role="alert">{say("ShowFailed")}</p>} />
                  </div>
                )
              })
          })
        )
    })
  )
}
