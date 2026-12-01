/**
 * Who is in the organization and with what role. An admin adds people, changes roles and removes members here. The
 * one thing a reader must not break: a role change and a removal show at once and are put back, with the server's
 * reason, when the server refuses (an organization keeps an admin); adding a person is not optimistic, since only the
 * server knows whose email it is.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Role, hasRole } from "@inventory/kernel/Role"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { ListTable } from "@inventory/ui/ListTable.component"
import { NotSet } from "@inventory/ui/NotSet.component"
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"
import { FieldGroup } from "@inventory/ui/components/field"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"

import { addOpen, addPersonForm } from "./AddPerson.form.ts"
import { actor as signedIn } from "./Session.atoms.ts"
import type { PersonRow } from "./internal/People.atoms.ts"
import { changeRole, people, peopleRows, remove, setRole } from "./internal/People.atoms.ts"
import { reportFormPress } from "./internal/forms.ts"
import { roleWords } from "./internal/roleWords.ts"

/** The capabilities shown beside each role in the selectors. */
const roleCapabilities: Record<Role, string> = {
  viewer: "can look",
  editor: "can import",
  admin: "can manage people"
}

const roleChoice = (role: Role): string => `${roleWords[role]}: ${roleCapabilities[role]}`

const roles: ReadonlyArray<{ readonly value: Role; readonly label: string }> = A.map(Role.literals, (value) => ({
  value,
  label: roleChoice(value)
}))

/**
 * The dialog that adds a person by the email they signed up with. Not optimistic: only the server knows whose email it
 * is. Its boxes are the Add person form's (`AddPerson.form.ts`), opened blank each time the dialog opens; closing it
 * lets go of an add on its way, as before.
 */
function AddPersonDialog() {
  const [open, setOpen] = useAtom(addOpen)
  const reset = useAtomSet(addPersonForm.submit)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        reset(Atom.Reset)
      }}
    >
      <DialogTrigger asChild>
        <Button>Add a person</Button>
      </DialogTrigger>
      <DialogContent>
        <AddPersonFields />
      </DialogContent>
    </Dialog>
  )
}

const pressAddPerson = reportFormPress("Add a person's form stopped before it was sent")

/**
 * The form inside the dialog. The button says it is adding while it waits, a box shows its problem on Save, and an
 * email nobody signed up with comes back as data, said on the email box so it can be corrected in place.
 */
function AddPersonFields() {
  const form = addPersonForm.useForm({ initial: {}, problems: noProblems })
  const waiting = useAtomValue(addPersonForm.submit, (result) => result.waiting)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // TanStack checks the boxes, then hands what was typed to the form's own submit, which says its own failures;
        // its Promise is taken in as an Effect on the page's runtime, and anything else that stops it is logged.
        pageRuntime().runFork(pressAddPerson(() => form.handleSubmit()))
      }}
    >
      <form.AppForm>
        <DialogHeader>
          <DialogTitle>Add a person</DialogTitle>
          <DialogDescription>They sign up first. Then add them here by the email they used.</DialogDescription>
        </DialogHeader>
        <FieldGroup className="my-4">
          <form.AppField name="email">
            {(field) => <field.TextField label="Email" type="email" autoComplete="off" required />}
          </form.AppField>
          <form.AppField name="role">
            {(field) => <field.ChoiceField label="Role" choices={Role.literals} labelOf={roleChoice} />}
          </form.AppField>
          <form.FormProblem title="Not added" />
        </FieldGroup>
        <DialogFooter>
          <form.SubmitButton waiting={waiting}>{waiting ? "Adding" : "Add"}</form.SubmitButton>
        </DialogFooter>
      </form.AppForm>
    </form>
  )
}

/**
 * The list's columns, for the person signed in: an admin's Role is a choice and their rows have Remove. The cells
 * write through the registry they are read in, so the columns are made again only when the person signed in changes.
 */
const peopleColumns = Atom.readable((get): ReadonlyArray<ListColumn<PersonRow>> => {
  const actor = get(signedIn)
  const admin = O.exists(actor, (member) => hasRole(member.role, "admin"))
  const registry = get.registry
  const removePerson = (person: Person) => registry.set(remove, person)
  return [
    {
      title: O.none(),
      id: "name",
      label: "Name",
      width: O.some(280),
      value: O.some(({ person }) => person.name),
      // The signed-in person's own row says so: the role and Remove beside it act on themself.
      cell: O.some(({ person }) =>
        O.exists(actor, (member) => person.memberId === member.id) ? (
          <>
            {person.name} <span className="font-normal text-muted-foreground">(you)</span>
          </>
        ) : (
          person.name
        )
      )
    },
    {
      width: O.none(),
      id: "email",
      label: "Email",
      value: O.some(({ person }) => O.match(person.email, { onNone: () => "", onSome: identity })),
      cell: O.some(({ person }) =>
        O.match(person.email, { onNone: (): React.ReactNode => <NotSet />, onSome: (email) => email })
      ),
      title: O.some(({ person }) => O.match(person.email, { onNone: () => "Not set", onSome: identity })),
      blank: ({ person }) => O.isNone(person.email)
    },
    {
      title: O.none(),
      id: "role",
      label: "Role",
      width: O.some(260),
      // Admin, Editor, Viewer: in the order of what each may do, and alphabetical too.
      value: O.some(({ person }) => roleWords[person.role]),
      facet: true,
      cell: O.some(({ person, saving }) =>
        admin && O.isSome(person.email) ? (
          <NativeSelect
            size="sm"
            aria-label={`Role of ${person.name}`}
            value={person.role}
            // This person's role is on its way to the server: the new one shows, and a second change waits for it.
            disabled={saving}
            onChange={(event) => {
              const role = event.target.value
              if (S.is(Role)(role)) changeRole(registry)(person, role)
            }}
          >
            {A.map(roles, (entry) => (
              <NativeSelectOption key={entry.value} value={entry.value}>
                {entry.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          roleWords[person.role]
        )
      )
    },
    {
      id: "joined",
      label: "Joined",
      width: O.some(190),
      // Sorted by the moment itself, as ISO text.
      value: O.some(({ person }) => O.match(person.joinedAt, { onNone: () => "", onSome: DateTime.formatIso })),
      searchable: false,
      cell: O.some(({ person }) =>
        O.match(person.joinedAt, { onNone: (): React.ReactNode => <NotSet />, onSome: when })
      ),
      title: O.some(({ person }) => O.match(person.joinedAt, { onNone: () => "Not set", onSome: when })),
      blank: ({ person }) => O.isNone(person.joinedAt)
    },
    ...(admin
      ? [
          {
            title: O.none(),
            value: O.none(),
            id: "actions",
            label: "Remove",
            width: O.some(120),
            end: true,
            cell: O.some(({ person }: PersonRow) => (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="xs">
                    Remove<span className="sr-only"> {person.name}</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {person.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      They lose access to{" "}
                      {O.match(actor, { onNone: () => null, onSome: (member) => member.organizationName })} at once.
                      Their account and what they imported stay.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep</AlertDialogCancel>
                    <AlertDialogAction onClick={() => removePerson(person)}>Remove</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ))
          }
        ]
      : [])
  ]
})

/** Who is in the organization and with what role. An admin adds people, changes roles and removes members here. */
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
              />
            )
          })
      })}
    </div>
  )
}
