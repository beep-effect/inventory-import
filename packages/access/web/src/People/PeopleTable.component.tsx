/**
 * The cells of the People table that draw more than a word: the name with "(you)", the email or "Not set", the role as
 * a choice for an admin, and Remove with its question. Each `…Cell` draws from what it is given, with no hook; the
 * cell the table draws (`PeopleTableName`, `PeopleTableRole`, `PeopleTableJoined`, `PeopleTableRemove`) reads what its
 * row's member needs from `PeopleCells.atoms.ts` and draws it. The role select and Remove are controls in their cells,
 * never the table's cell editor: Tab reaches them, and the table stays a plain table.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type * as React from "react"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import type { DisplayName } from "@inventory/kernel/Text"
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
import { removeCellOf, roleCellOf, youOf } from "./PeopleCells.atoms.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

const roles: ReadonlyArray<{ readonly value: Role; readonly label: string }> = A.map(Role.literals, (value) => ({
  value,
  label: roleChoice(value)
}))

/**
 * What the name cell takes: the name, and whether they are the one signed in.
 *
 * @category models
 */
export type PeopleTableNameCellProps = { readonly name: string; readonly you: boolean }

/** A person's name. The signed-in person's own row says so: the role and Remove beside it act on themself.
 *
 * @category constructors
 */
export function PeopleTableNameCell({ name, you }: PeopleTableNameCellProps) {
  return you ? (
    <>
      {name} <span className="font-normal text-muted-foreground">(you)</span>
    </>
  ) : (
    name
  )
}

/**
 * What the table gives the name cell: the name, and the row's member.
 *
 * @category models
 */
export type PeopleTableNameProps = CellReadingProps<DisplayName, { readonly memberId: MemberId }>

/** The name column's cell: the name, with "(you)" on the signed-in person's own row.
 *
 * @category constructors
 */
export function PeopleTableName({ value, fields }: PeopleTableNameProps) {
  return <PeopleTableNameCell name={value} you={useAtomValue(youOf(fields.memberId))} />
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
  return O.match(person.email, {
    onNone: (): React.ReactNode => <NotSet />,
    // Whole on hover, where the column cuts it short.
    onSome: (email) => (
      <span className="block truncate" title={Redacted.value(email)}>
        {Redacted.value(email)}
      </span>
    )
  })
}

/**
 * What the table gives the Joined cell: the instant, and the reader's formatters.
 *
 * @category models
 */
export type PeopleTableJoinedProps = CellReadingProps<DateTime.Utc, {}>

/** When a person joined: medium date, with the full date and time on hover.
 *
 * @category constructors
 */
export function PeopleTableJoined({ value, formatters }: PeopleTableJoinedProps) {
  const mediumDate = new Intl.DateTimeFormat(formatters.reader.locale, {
    dateStyle: "medium",
    timeZone: formatters.reader.zone.id
  })
  return (
    <span title={formatters.dateIn(value, formatters.reader.zone, "DayAndShortTime")}>
      {DateTime.formatIntl(value, mediumDate)}
    </span>
  )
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
        if (Role.is(role)) onRole(role)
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
 * What the table gives the role cell: the role, and the row's member.
 *
 * @category models
 */
export type PeopleTableRoleProps = CellReadingProps<Role, { readonly memberId: MemberId }>

/** The role column's cell: a choice for an admin, of anyone with an email; the role's word for everyone else.
 *
 * @category constructors
 */
export function PeopleTableRole({ value, fields }: PeopleTableRoleProps) {
  return O.match(useAtomValue(roleCellOf(fields.memberId)), {
    onNone: (): React.ReactNode => roleWords[value],
    onSome: (props) => <PeopleTableRoleCell {...props} />
  })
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

/**
 * What the Remove column's cell takes: the row's member.
 *
 * @category models
 */
export type PeopleTableRemoveProps = { readonly memberId: MemberId }

/** The Remove column's cell, which only an admin's table has.
 *
 * @category constructors
 */
export function PeopleTableRemove({ memberId }: PeopleTableRemoveProps) {
  return O.match(useAtomValue(removeCellOf(memberId)), {
    onNone: () => null,
    onSome: (props) => <PeopleTableRemoveCell {...props} />
  })
}
