/**
 * The cells of the People list that draw more than a word: the name with "(you)", the email or "Not set", the role as
 * a choice for an admin, when they joined, and Remove with its question.
 *
 * **Gotchas**
 *
 * `PeopleTable.atoms.ts` calls each cell as a plain function while the list draws, so a cell here may not use a hook:
 * one that needs one draws a child component, as `AuditEventsTableWhenCell` draws `AuditEventsTableDate`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type * as React from "react"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { when } from "@inventory/ui/Dates.rules"
import { NotSet } from "@inventory/ui/NotSet.component"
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
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"

import { roleWords } from "../Access.data.ts"
import { roleChoice } from "./People.rules.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

const roles: ReadonlyArray<{ readonly value: Role; readonly label: string }> = A.map(Role.literals, (value) => ({
  value,
  label: roleChoice(value)
}))

/**
 * What the name cell takes: the person, and whether they are the one signed in.
 *
 * @category models
 */
export type PeopleTableNameCellProps = { readonly person: Person; readonly you: boolean }

/** A person's name. The signed-in person's own row says so: the role and Remove beside it act on themself.
 *
 * @category constructors
 */
export function PeopleTableNameCell({ person, you }: PeopleTableNameCellProps) {
  return you ? (
    <>
      {person.name} <span className="font-normal text-muted-foreground">(you)</span>
    </>
  ) : (
    person.name
  )
}

/**
 * What the email cell takes: its row.
 *
 * @category models
 */
export type PeopleTableEmailCellProps = PersonRow

/** A person's email, or "Not set".
 *
 * @category constructors
 */
export function PeopleTableEmailCell({ person }: PeopleTableEmailCellProps) {
  return O.match(person.email, { onNone: (): React.ReactNode => <NotSet />, onSome: Redacted.value })
}

/**
 * What the role cell takes: its row, whether an admin is looking, and what to do with a role chosen.
 *
 * @category models
 */
export type PeopleTableRoleCellProps = {
  readonly person: Person
  readonly saving: boolean
  readonly admin: boolean
  readonly onRole: (role: Role) => void
}

/** A person's role: a choice for an admin, of anyone with an email; its word for everyone else.
 *
 * @category constructors
 */
export function PeopleTableRoleCell({ person, saving, admin, onRole }: PeopleTableRoleCellProps) {
  return admin && O.isSome(person.email) ? (
    <NativeSelect
      size="sm"
      aria-label={`Role of ${person.name}`}
      value={person.role}
      // This person's role is on its way to the server: the new one shows, and a second change waits for it.
      disabled={saving}
      onChange={(event) => {
        const role = event.target.value
        if (S.is(Role)(role)) onRole(role)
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
}

/**
 * What the joined cell takes: its row.
 *
 * @category models
 */
export type PeopleTableJoinedCellProps = PersonRow

/** When a person joined, or "Not set".
 *
 * @category constructors
 */
export function PeopleTableJoinedCell({ person }: PeopleTableJoinedCellProps) {
  return O.match(person.joinedAt, { onNone: (): React.ReactNode => <NotSet />, onSome: when })
}

/**
 * What the Remove cell takes: the person, the member signed in, and what to do once the removal is confirmed.
 *
 * @category models
 */
export type PeopleTableRemoveCellProps = {
  readonly person: Person
  readonly actor: O.Option<Member>
  readonly onRemove: (person: Person) => void
}

/** Remove, which asks first and names the organization the person leaves.
 *
 * @category constructors
 */
export function PeopleTableRemoveCell({ person, actor, onRemove }: PeopleTableRemoveCellProps) {
  return (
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
            They lose access to {O.match(actor, { onNone: () => null, onSome: (member) => member.organizationName })} at
            once. Their account and what they imported stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction onClick={() => onRemove(person)}>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
