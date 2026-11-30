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
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import type { NotSentElsewhere } from "@inventory/client/MemberAtoms"
import { optimisticChange, optimisticWrite, shown } from "@inventory/client/OptimisticAtoms"
import { pageRuntime } from "@inventory/client/PageRuntime"
import { failureOf, sayError } from "@inventory/client/SayError"
import type { MemberId } from "@inventory/kernel/Ids"
import { Role, hasRole } from "@inventory/kernel/Role"
import { when } from "@inventory/ui/Dates"
import type { ListColumn } from "@inventory/ui/ListTable"
import { ListTable } from "@inventory/ui/ListTable"
import { NotSet } from "@inventory/ui/NotSet"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader"
import { ReferenceLine } from "@inventory/ui/ReferenceLine"
import { TableSkeleton } from "@inventory/ui/Skeletons"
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

import type { AccessApiClient, AccessClient } from "./Access.runtime.ts"
import { accessApi, accessKeys } from "./Access.runtime.ts"
import { addOpen, addPersonForm } from "./AddPerson.form.ts"
import { actor as signedIn } from "./Session.atoms.ts"

/** A person as the table shows them: with whether their role is being saved. */
type PersonRow = Person & { readonly saving: boolean }

/** The person a row shows, as the server and the cache have them. */
const personOf = ({ saving: _saving, ...person }: PersonRow): Person => Person.make(person)

/** A role as one word, as the Role column's filter and the rows of people who cannot change it show it. */
const roleWords: Record<Role, string> = { viewer: "Viewer", editor: "Editor", admin: "Admin" }

/** A role as a choice reads: the role and what it may do. */
const roleChoices: Record<Role, string> = {
  viewer: "Viewer: can look",
  editor: "Editor: can import",
  admin: "Admin: can manage people"
}

const roles: ReadonlyArray<{ readonly value: Role; readonly label: string }> = A.map(Role.literals, (value) => ({
  value,
  label: roleChoices[value]
}))

/** The people of the organization, as the server has them, with each optimistic change on top while it is saved. */
const people = shown(
  accessApi.query((api) => api.people.list(), { keep: "unwatched", reactivityKeys: O.some(accessKeys.people) })
)

/** The people whose role is on its way to the server: their row shows the new role, and waits for it. */
const savingRoles = Atom.make(HashSet.empty<MemberId>())

/** A role change the person made on one row. */
type RoleChange = { readonly person: Person; readonly role: Role }

/** What sending a role change can fail with: whatever the client's `setRole` fails with. */
type RoleChangeFailure = Effect.Error<ReturnType<AccessApiClient["people"]["setRole"]>> | NotSentElsewhere

/**
 * A role change, shown at once and put back, with the reason, if the server refuses (the last admin of an
 * organization cannot become a viewer). It writes an audit line, so the activity is asked again.
 */
const sendRoleChange = Effect.fn("PeopleScreen.setRole")(function* (
  input: RoleChange
): Effect.fn.Return<Person, RoleChangeFailure, AtomRegistry.AtomRegistry | AccessClient> {
  const registry = yield* AtomRegistry.AtomRegistry
  const memberId = input.person.memberId
  registry.update(savingRoles, HashSet.add(memberId))
  return yield* accessApi
    .send((api) => api.people.setRole({ params: { memberId }, payload: ChangeRole.make({ role: input.role }) }))
    .pipe(Effect.ensuring(Effect.sync(() => registry.update(savingRoles, HashSet.remove(memberId)))))
})

const setRole = optimisticWrite({
  send: sendRoleChange,
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, input: RoleChange) =>
      A.map(list, (entry) =>
        entry.memberId === input.person.memberId ? Person.make({ ...entry, role: input.role }) : entry
      )
    )
  ],
  failed: (input) => `${input.person.name}'s role was not changed.`,
  settled: O.some(accessKeys.activity)
})

/** A removal, shown at once and put back, with the reason, if the server refuses (an organization keeps an admin). */
const remove = optimisticWrite({
  send: (person: Person) => accessApi.send((api) => api.people.remove({ params: { memberId: person.memberId } })),
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, person: Person) =>
      A.filter(list, (entry) => entry.memberId !== person.memberId)
    )
  ],
  failed: (person) => `${person.name} was not removed.`,
  settled: O.some(accessKeys.activity)
})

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

/**
 * The form inside the dialog. The button says it is adding while it waits, a box shows its problem on Save, and an
 * email nobody signed up with comes back as data, said on the email box so it can be corrected in place.
 */
function AddPersonFields() {
  const form = addPersonForm.useForm({ initial: {} })
  const waiting = useAtomValue(addPersonForm.submit, (result) => result.waiting)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // TanStack checks the boxes, then hands what was typed to the form's own submit, which says its own failures;
        // its Promise is taken in as an Effect on the page's runtime, and anything else that stops it is logged.
        pageRuntime().runFork(
          Effect.promise(() => form.handleSubmit()).pipe(
            Effect.ignoreCause({ log: "Error", message: "Add a person's form stopped before it was sent" })
          )
        )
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
            {(field) => (
              <field.ChoiceField label="Role" choices={Role.literals} labelOf={(role) => roleChoices[role]} />
            )}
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
 * The list's rows: each says whether its role is on its way to the server. Carried in the row itself: the table
 * redraws a row when its data changes, and the list the server sends back after a change can be the very object shown
 * before.
 */
const peopleRows = Atom.readable((get): ReadonlyArray<PersonRow> => {
  const saving = get(savingRoles)
  return A.map(O.match(AsyncResult.value(get(people)), { onNone: A.empty<Person>, onSome: identity }), (person) => ({
    ...person,
    saving: HashSet.has(saving, person.memberId)
  }))
})

/**
 * The list's columns, for the person signed in: an admin's Role is a choice and their rows have Remove. The cells
 * write through the registry they are read in, so the columns are made again only when the person signed in changes.
 */
const peopleColumns = Atom.readable((get): ReadonlyArray<ListColumn<PersonRow>> => {
  const actor = get(signedIn)
  const admin = O.exists(actor, (member) => hasRole(member.role, "admin"))
  const registry = get.registry
  const changeRole = (change: { readonly person: Person; readonly role: Role }) => registry.set(setRole, change)
  const removePerson = (person: Person) => registry.set(remove, person)
  return [
    {
      title: O.none(),
      id: "name",
      label: "Name",
      width: O.some(280),
      value: O.some((person) => person.name),
      // The signed-in person's own row says so: the role and Remove beside it act on themself.
      cell: O.some((person) =>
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
      value: O.some((person) => O.match(person.email, { onNone: () => "", onSome: identity })),
      cell: O.some((person) =>
        O.match(person.email, { onNone: (): React.ReactNode => <NotSet />, onSome: (email) => email })
      ),
      title: O.some((person) => O.match(person.email, { onNone: () => "Not set", onSome: identity })),
      blank: (person) => O.isNone(person.email)
    },
    {
      title: O.none(),
      id: "role",
      label: "Role",
      width: O.some(260),
      // Admin, Editor, Viewer: in the order of what each may do, and alphabetical too.
      value: O.some((person) => roleWords[person.role]),
      facet: true,
      cell: O.some((person) =>
        admin && O.isSome(person.email) ? (
          <NativeSelect
            size="sm"
            aria-label={`Role of ${person.name}`}
            value={person.role}
            // This person's role is on its way to the server: the new one shows, and a second change waits for it.
            disabled={person.saving}
            onChange={(event) => {
              const role = event.target.value
              if (S.is(Role)(role)) changeRole({ person: personOf(person), role })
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
      value: O.some((person) => O.match(person.joinedAt, { onNone: () => "", onSome: DateTime.formatIso })),
      searchable: false,
      cell: O.some((person) => O.match(person.joinedAt, { onNone: (): React.ReactNode => <NotSet />, onSome: when })),
      title: O.some((person) => O.match(person.joinedAt, { onNone: () => "Not set", onSome: when })),
      blank: (person) => O.isNone(person.joinedAt)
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
            cell: O.some((person: PersonRow) => (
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
                    <AlertDialogAction onClick={() => removePerson(personOf(person))}>Remove</AlertDialogAction>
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
                rowKey={(person) => person.memberId}
                empty="Nobody is here yet."
                updating={list.waiting}
              />
            )
          })
      })}
    </div>
  )
}
