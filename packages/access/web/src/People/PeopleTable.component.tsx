/**
 * The People table shows each member's name, email, role and join date. {@link PeopleTableName} checks
 * whether the row belongs to the viewer. {@link PeopleTableNameCell} reads {@link peopleLabels} to add
 * the localized "(you)" label. {@link PeopleTableEmailCell}, {@link PeopleTableRoleCell} and
 * {@link PeopleTableRemoveCell} receive their data through props.
 * {@link PeopleTableJoined} formats the date with the time available on hover.
 * {@link PeopleTableRole} and {@link PeopleTableRemove} read the row data and actions available to the viewer.
 * Tab reaches the role selector and Remove button directly. The table has no cell editor.
 * The Remove cell explains why the organization's only admin cannot be removed.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Atom from "effect/reactivity/Atom"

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
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

import { roleWords } from "../Access.data.ts"
import type { peopleDetails } from "./Groups.atoms.ts"
import { peopleLabels } from "./Groups.atoms.ts"
import { peopleDetailBook } from "./People.catalog.ts"
import { roleChoice } from "./People.rules.ts"
import { removeCellOf, roleCellOf, youOf } from "./PeopleCells.atoms.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

const detailCase = peopleDetailBook.cases.cases

/**
 * What {@link PeopleTableNameCell} takes: the name, and whether they are the one signed in.
 *
 * @category models
 */
export type PeopleTableNameCellProps = { readonly name: string; readonly you: boolean }

/** A person's name. The signed-in person's own row says so: the role and Remove beside it act on themself.
 * {@link PeopleTableName} decides whether this is the viewer's row. {@link peopleLabels} supplies the "(you)" label.
 *
 * @category constructors
 */
export function PeopleTableNameCell({ name, you }: PeopleTableNameCellProps) {
  const say = useAtomValue(peopleLabels)
  return you ? (
    <>
      {name} <span className="font-normal text-muted-foreground">{say("You")}</span>
    </>
  ) : (
    name
  )
}

/**
 * The table passes the name and member ID to {@link PeopleTableName} through {@link CellReadingProps}.
 *
 * @category models
 */
export type PeopleTableNameProps = CellReadingProps<DisplayName, { readonly memberId: MemberId }>

/** The name column's cell: the name, with "(you)" on the signed-in person's own row.
 *
 * **Details**
 *
 * {@link youOf} tells {@link PeopleTableNameCell} whether to mark this row.
 *
 * @category constructors
 */
export function PeopleTableName({ value, fields }: PeopleTableNameProps) {
  return <PeopleTableNameCell name={value} you={useAtomValue(youOf(fields.memberId))} />
}

/**
 * The person's {@link PersonRow} passed to {@link PeopleTableEmailCell}.
 *
 * @category models
 */
export type PeopleTableEmailCellProps = PersonRow

/** A person's email, or "Not set" from {@link NotSet}.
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
 * The table passes the instant and the reader's formatters to {@link PeopleTableJoined} through {@link CellReadingProps}.
 *
 * @category models
 */
export type PeopleTableJoinedProps = CellReadingProps<DateTime.Utc, {}>

/** When a person joined: medium date, with the full date and time on hover.
 *
 * @category constructors
 */
export function PeopleTableJoined({ value, formatters }: PeopleTableJoinedProps) {
  return <span title={formatters.moment(value)}>{formatters.day(value)}</span>
}

/**
 * What {@link PeopleTableRoleCell} takes: its row, whether an admin is looking, and what to do with a role chosen.
 *
 * @category models
 */
export type PeopleTableRoleCellProps = {
  readonly say: Atom.Type<typeof peopleLabels>
  readonly detail: Atom.Type<typeof peopleDetails>
  readonly person: Person
  readonly saving: boolean
  readonly admin: boolean
  readonly onRole: (role: Role) => void
}

/** A person's role: a choice for an admin, of anyone with an email; its word for everyone else.
 * {@link roleChoice} labels the choices. Everyone else sees the label from {@link roleWords}.
 * {@link PeopleTableRole} passes the props from {@link roleCellOf}, including whether the viewer can edit
 * the role and whether a save is in progress.
 *
 * @category constructors
 */
export function PeopleTableRoleCell({ say, detail, person, saving, admin, onRole }: PeopleTableRoleCellProps) {
  const roles = A.map(Role.literals, (value) => ({ value, label: say(roleChoice(value)) }))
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
      <SelectTrigger
        size="sm"
        className="max-md:min-h-11"
        aria-label={detail(detailCase.RoleOf.make({ name: person.name }))}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {A.map(roles, (entry) => (
          <SelectItem className="max-md:min-h-11" key={entry.value} value={entry.value}>
            {entry.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : (
    say(roleWords[person.role])
  )
}

/**
 * The table passes the role and member ID to {@link PeopleTableRole} through {@link CellReadingProps}.
 *
 * @category models
 */
export type PeopleTableRoleProps = CellReadingProps<Role, { readonly memberId: MemberId }>

/** The role column's cell: a choice for an admin, of anyone with an email; the role's word for everyone else.
 *
 * **Details**
 *
 * {@link roleCellOf} supplies the props for {@link PeopleTableRoleCell} when the member can be read.
 *
 * @category constructors
 */
export function PeopleTableRole({ value, fields }: PeopleTableRoleProps) {
  const say = useAtomValue(peopleLabels)
  return O.match(useAtomValue(roleCellOf(fields.memberId)), {
    onNone: (): React.ReactNode => say(roleWords[value]),
    onSome: (props) => <PeopleTableRoleCell {...props} />
  })
}

/**
 * What {@link PeopleTableRemoveCell} takes: the person, the member signed in, whether they are the only admin,
 * and what to do once the removal is confirmed.
 *
 * @category models
 */
export type PeopleTableRemoveCellProps = {
  readonly say: Atom.Type<typeof peopleLabels>
  readonly detail: Atom.Type<typeof peopleDetails>
  readonly person: Person
  readonly actor: O.Option<Member>
  readonly onlyAdmin: boolean
  readonly onRemove: (person: Person) => void
}

/**
 * Remove, which asks first and names the organization the person leaves. For the only admin it is held, and says why
 * beside it: the whole reason is its description and its tooltip.
 * {@link removeCellOf} checks whether the person is the only admin.
 *
 * @category constructors
 */
export function PeopleTableRemoveCell({ say, detail, person, actor, onlyAdmin, onRemove }: PeopleTableRemoveCellProps) {
  return onlyAdmin ? (
    <span className="flex items-center gap-2">
      <Tooltip type="description">
        <TooltipTrigger
          render={<Button variant="ghost" size="xs" className="max-md:min-h-11" disabled focusableWhenDisabled />}
        >
          {say("Remove")}
          <span className="sr-only"> {person.name}</span>
        </TooltipTrigger>
        <TooltipContent>{detail(detailCase.OnlyAdminHelp.make({ name: person.name }))}</TooltipContent>
      </Tooltip>
      <span className="text-xs text-muted-foreground">{say("OnlyAdmin")}</span>
    </span>
  ) : (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="xs" className="max-md:min-h-11" />}>
        {say("Remove")}
        <span className="sr-only"> {person.name}</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{detail(detailCase.RemovePerson.make({ name: person.name }))}</AlertDialogTitle>
          <AlertDialogDescription>
            {O.match(actor, {
              onNone: () => null,
              onSome: (member) => detail(detailCase.LoseAccess.make({ name: member.organizationName }))
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose size="touch" value="cancel">
            {say("KeepPerson")}
          </AlertDialogClose>
          <AlertDialogClose
            size="touch"
            value="confirm"
            data-agent-confirm={detail(detailCase.RemoveAction.make({ name: person.name }))}
            action={() => onRemove(person)}
          >
            {say("Remove")}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * The row's member ID passed to {@link PeopleTableRemove}.
 *
 * @category models
 */
export type PeopleTableRemoveProps = { readonly memberId: MemberId }

/** The Remove column's cell. In the page registry, {@link removeCellOf} supplies the props for
 * {@link PeopleTableRemoveCell} only when the selected writer can address the row.
 *
 * @category constructors
 */
export function PeopleTableRemove({ memberId }: PeopleTableRemoveProps) {
  return O.match(useAtomValue(removeCellOf(memberId)), {
    onNone: () => null,
    onSome: (props) => <PeopleTableRemoveCell {...props} />
  })
}
