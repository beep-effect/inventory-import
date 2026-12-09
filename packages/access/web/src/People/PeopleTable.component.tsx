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

import type * as React from "react"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { when } from "@inventory/ui/Dates.rules"
import { NotSet } from "@inventory/ui/NotSet.component"
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"

import { roleWords } from "../Access.data.ts"
import { roleChoice } from "./People.rules.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

// The choices as the select's `items`, so its trigger says the chosen role before the list has ever opened.
const roles = A.map(Role.literals, (value) => ({ value, label: roleChoice(value) }))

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
    <Select
      items={roles}
      value={person.role}
      // This person's role is on its way to the server: the new one shows, and a second change waits for it.
      disabled={saving}
      onValueChange={(role) => {
        if (Role.is(role)) onRole(role)
      }}
    >
      <SelectTrigger size="sm" aria-label={`Role of ${person.name}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {A.map(roles, (entry) => (
          <SelectItem key={entry.value} value={entry.value}>
            {entry.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
      <AlertDialogTrigger render={<Button variant="ghost" size="xs" />}>
        Remove<span className="sr-only"> {person.name}</span>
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
          <AlertDialogClose value="cancel">Keep</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={`Removes ${person.name} from the organization`}
            action={() => onRemove(person)}
          >
            Remove
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
