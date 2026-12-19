/**
 * Teams and defined roles on the People page. An admin groups members in {@link GroupsTeams} and defines roles
 * under the three base roles in {@link GroupsRoles}. A team does not change who may see or change items and
 * imports.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization-teams.tsx
// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization-roles.tsx

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { DefinedRoleName, pluginPermissionsOf } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"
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
import { Checkbox } from "@inventory/ui/components/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"
import { FieldLegend, FieldSet } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@inventory/ui/components/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@inventory/ui/components/table"

import {
  addMemberToTeam,
  createNamedTeam,
  defineNamedRole,
  definedGrants,
  definedRoles,
  deleteNamedTeam,
  grantNamedRole,
  peopleDetails,
  peopleLabels,
  removeMemberFromTeam,
  renameNamedTeam,
  revokeNamedRole,
  roleEditor,
  teamEditorOf,
  teamName,
  teams
} from "./Groups.atoms.ts"
import { people } from "./People.atoms.ts"
import { peopleDetailBook } from "./People.catalog.ts"
import * as RoleEditorState from "./RoleEditor.state.ts"
import * as TeamEditorState from "./TeamEditor.state.ts"

const roleLabels = { admin: "Admin", editor: "Editor", viewer: "Viewer" } as const

const nameOf: {
  (memberId: string): (members: ReadonlyArray<Person>) => string
  (members: ReadonlyArray<Person>, memberId: string): string
} = dual(2, (members: ReadonlyArray<Person>, memberId: string): string =>
  O.match(
    A.findFirst(members, (one) => one.memberId === memberId),
    {
      onNone: () => memberId,
      onSome: (one) => one.name
    }
  )
)

const membersOf = (peopleList: AsyncResult.AsyncResult<ReadonlyArray<Person>, unknown>): ReadonlyArray<Person> =>
  peopleList.pipe(AsyncResult.value, O.toArray, A.flatten)

function CreateTeam() {
  const say = useAtomValue(peopleLabels)
  const [name, setName] = useAtom(teamName)
  const createTeam = useAtomSet(createNamedTeam)
  useAtomMount(createNamedTeam)
  const submit = () => {
    const team = DisplayName.decodeOption(name)
    if (O.isNone(team)) return
    createTeam(team.value)
    setName("")
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        aria-label={say("TeamName")}
        className="min-h-11 flex-1"
        maxLength={200}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={say("TeamName")}
      />
      <Button size="touch" disabled={O.isNone(DisplayName.decodeOption(name))} onClick={submit}>
        {say("Create")}
      </Button>
    </div>
  )
}

function TeamMemberRow(props: {
  readonly team: Team
  readonly memberId: MemberId
  readonly members: ReadonlyArray<Person>
}) {
  const detail = useAtomValue(peopleDetails)
  const say = useAtomValue(peopleLabels)
  const name = nameOf(props.members, props.memberId)
  const removeMember = useAtomSet(removeMemberFromTeam)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
      <Button
        variant="ghost"
        size="touch"
        aria-label={detail(peopleDetailBook.cases.cases.RemoveFromTeam.make({ name }))}
        onClick={() => removeMember({ id: props.team.id, member: props.memberId })}
      >
        {say("Remove")}
      </Button>
    </div>
  )
}

function MemberChoice({
  choices,
  choose,
  placeholder,
  label
}: {
  readonly choices: ReadonlyArray<{ readonly value: string; readonly label: string }>
  readonly choose: (value: string) => void
  readonly placeholder: string
  readonly label: string
}) {
  return (
    <Select
      items={A.fromIterable(choices)}
      value={null}
      placeholder={placeholder}
      disabled={A.isReadonlyArrayEmpty(choices)}
      onValueChange={(value) => {
        if (P.isNotNull(value)) choose(value)
      }}
    >
      <SelectTrigger className="min-h-11 max-w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {A.map(choices, (choice) => (
          <SelectItem className="min-h-11" key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AddToTeam(props: { readonly team: Team; readonly members: ReadonlyArray<Person> }) {
  const detail = useAtomValue(peopleDetails)
  const say = useAtomValue(peopleLabels)
  const addMember = useAtomSet(addMemberToTeam)
  const choose = (value: string) => {
    const member = MemberId.decodeOption(value)
    if (O.isNone(member)) return
    addMember({ id: props.team.id, member: member.value })
  }
  const choices = A.map(
    A.filter(props.members, (one) => !A.contains(props.team.members, one.memberId)),
    (person): { readonly value: string; readonly label: string } => ({
      value: person.memberId,
      label: person.name
    })
  )
  if (A.isReadonlyArrayEmpty(choices)) return null
  // Nothing stays chosen: picking someone adds them, and the select says "Add someone" again.
  return (
    <MemberChoice
      choices={choices}
      choose={choose}
      placeholder={say("AddSomeone")}
      label={detail(peopleDetailBook.cases.cases.AddToTeam.make({ name: props.team.name }))}
    />
  )
}

function TeamCard({ team, members }: { readonly team: Team; readonly members: ReadonlyArray<Person> }) {
  const [state, send] = useAtom(teamEditorOf(team.id))
  const say = useAtomValue(peopleLabels)
  const detail = useAtomValue(peopleDetails)
  const name = TeamEditorState.State.$is("Closed")(state) ? team.name : state.name
  const title = detail(peopleDetailBook.cases.cases.ManageTeam.make({ name: team.name }))
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="min-w-0 text-sm font-medium wrap-anywhere">{team.name}</span>
      <Dialog
        open={!TeamEditorState.State.$is("Closed")(state)}
        onOpenChange={(open) =>
          send(open ? TeamEditorState.Message.Open({ name: team.name }) : TeamEditorState.Message.Close())
        }
      >
        <DialogTrigger aria-label={title} render={<Button variant="outline" size="touch" />}>
          {say("Manage")}
        </DialogTrigger>
        <DialogContent className="[&_[data-slot=dialog-close]]:size-11">
          <DialogHeader>
            <DialogTitle className="me-10 wrap-anywhere">{title}</DialogTitle>
            <DialogDescription>{say("TeamHelp")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Input
              className="min-h-11 min-w-0 flex-1"
              aria-label={say("TeamName")}
              maxLength={200}
              value={name}
              onChange={(event) => send(TeamEditorState.Message.Edit({ name: event.target.value }))}
            />
            <Button
              size="touch"
              disabled={name === team.name || O.isNone(DisplayName.decodeOption(name))}
              onClick={() => send(TeamEditorState.Message.Rename())}
            >
              {say("Rename")}
            </Button>
          </div>
          <h3 className="text-sm font-medium">{say("Members")}</h3>
          {A.isReadonlyArrayEmpty(team.members) ? (
            <p className="text-sm text-muted-foreground">{say("NoMembers")}</p>
          ) : (
            A.map(team.members, (memberId) => (
              <TeamMemberRow key={memberId} team={team} memberId={memberId} members={members} />
            ))
          )}
          <AddToTeam team={team} members={members} />
          <DialogFooter>
            <AlertDialog
              open={TeamEditorState.State.$is("Confirming")(state)}
              onOpenChange={(open, { returnValue }) =>
                send(
                  open
                    ? TeamEditorState.Message.Ask()
                    : returnValue === "confirm"
                      ? TeamEditorState.Message.Delete()
                      : TeamEditorState.Message.Keep()
                )
              }
            >
              <AlertDialogTrigger render={<Button variant="outline" size="touch" />}>
                {say("Delete")}
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="wrap-anywhere">
                    {detail(peopleDetailBook.cases.cases.DeleteTeam.make({ name: team.name }))}
                  </AlertDialogTitle>
                  <AlertDialogDescription>{say("DeleteHelp")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogClose size="touch" value="cancel">
                    {say("Keep")}
                  </AlertDialogClose>
                  <AlertDialogClose
                    size="touch"
                    value="confirm"
                    variant="destructive"
                    data-agent-confirm={detail(peopleDetailBook.cases.cases.DeleteTeam.make({ name: team.name }))}
                  >
                    {say("Delete")}
                  </AlertDialogClose>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  )
}

/** Manage each {@link Team} without changing members' access to inventory.
 * @category constructors
 */
export function GroupsTeams() {
  const say = useAtomValue(peopleLabels)
  const teamList = useAtomValue(teams)
  const members = membersOf(useAtomValue(people))
  useAtomMount(renameNamedTeam)
  useAtomMount(deleteNamedTeam)
  useAtomMount(addMemberToTeam)
  useAtomMount(removeMemberFromTeam)
  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 sm:px-9">
      <div className="flex flex-col gap-4">
        <h2 className="text-base font-medium">{say("Teams")}</h2>
        <p className="text-sm text-muted-foreground">{say("TeamHelp")}</p>
        <CreateTeam />
        {AsyncResult.match(teamList, {
          onInitial: () => <p role="status">{say("Loading")}</p>,
          onFailure: readFailed,
          onSuccess: ({ value }) =>
            A.isReadonlyArrayEmpty(value) ? (
              <p className="text-sm text-muted-foreground">{say("NoTeams")}</p>
            ) : (
              <ul className="divide-y border-y">
                {A.map(value, (team) => (
                  <TeamCard key={team.id} team={team} members={members} />
                ))}
              </ul>
            )
        })}
      </div>
    </section>
  )
}

const permissions = (kept: PluginPermissions.Encoded) =>
  [
    {
      heading: "Organization",
      actions: A.map(kept.organization, (action) => ({
        key: RoleEditorState.permissionKey("organization", action),
        label: ({ update: "UpdateOrganization", delete: "DeleteOrganization" } as const)[action]
      }))
    },
    {
      heading: "People",
      actions: A.map(kept.member, (action) => ({
        key: RoleEditorState.permissionKey("member", action),
        label: ({ create: "CreateMember", update: "UpdateMember", delete: "DeleteMember" } as const)[action]
      }))
    },
    {
      heading: "Invitations",
      actions: A.map(kept.invitation, (action) => ({
        key: RoleEditorState.permissionKey("invitation", action),
        label: ({ create: "CreateInvitation", cancel: "CancelInvitation" } as const)[action]
      }))
    },
    {
      heading: "Teams",
      actions: A.map(kept.team, (action) => ({
        key: RoleEditorState.permissionKey("team", action),
        label: ({ create: "CreateTeam", update: "UpdateTeam", delete: "DeleteTeam" } as const)[action]
      }))
    },
    {
      heading: "Roles",
      actions: A.map(kept.ac, (action) => ({
        key: RoleEditorState.permissionKey("ac", action),
        label: ({ create: "CreateRole", read: "ReadRole", update: "UpdateRole", delete: "DeleteRole" } as const)[action]
      }))
    }
  ] as const

function PermissionList() {
  const say = useAtomValue(peopleLabels)
  const [state, send] = useAtom(roleEditor)
  if (RoleEditorState.State.$is("Closed")(state)) return null
  const { base, away } = state
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {A.map(permissions(pluginPermissionsOf(base)), ({ heading, actions }) =>
        A.isReadonlyArrayEmpty<unknown>(actions) ? null : (
          <FieldSet key={heading}>
            <FieldLegend>{say(heading)}</FieldLegend>
            {A.map(actions, ({ key, label }) => (
              <Label key={key} htmlFor={key} className="flex min-h-11 cursor-pointer items-center">
                <Checkbox
                  id={key}
                  checked={!HashSet.has(away, key)}
                  onCheckedChange={(checked) =>
                    send(RoleEditorState.Message.Permission({ key, keep: checked === true }))
                  }
                />
                {say(label)}
              </Label>
            ))}
          </FieldSet>
        )
      )}
    </div>
  )
}

function DefineRoleForm() {
  const say = useAtomValue(peopleLabels)
  const baseRoles = A.map(Role.literals, (value) => ({ value, label: say(roleLabels[value]) }))
  const [state, send] = useAtom(roleEditor)
  useAtomMount(defineNamedRole)
  const editing = RoleEditorState.State.$is("Editing")(state)
  const newRole = editing ? state.name : ""
  return (
    <Dialog
      open={editing}
      onOpenChange={(open) => send(open ? RoleEditorState.Message.Open() : RoleEditorState.Message.Close())}
    >
      <DialogTrigger render={<Button size="touch" />}>{say("Define")}</DialogTrigger>
      <DialogContent className="[&_[data-slot=dialog-close]]:size-11">
        <DialogHeader>
          <DialogTitle>{say("Define")}</DialogTitle>
          <DialogDescription>{say("PermissionHelp")}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="role-name">{say("RoleName")}</Label>
        <Input
          id="role-name"
          aria-describedby="role-hint"
          className="min-h-11"
          value={newRole}
          maxLength={32}
          onChange={(event) => send(RoleEditorState.Message.Name({ name: event.target.value }))}
        />
        <p id="role-hint" className="text-sm text-muted-foreground">
          {say("RoleHint")}
        </p>
        <Select
          items={baseRoles}
          value={editing ? state.base : null}
          onValueChange={(value) => {
            if (P.isNotNull(value)) send(RoleEditorState.Message.Base({ base: value }))
          }}
        >
          <SelectTrigger className="min-h-11" aria-label={say("Base")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {A.map(baseRoles, (choice) => (
              <SelectItem className="min-h-11" key={choice.value} value={choice.value}>
                {choice.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <PermissionList />
        <DialogFooter>
          <Button
            size="touch"
            disabled={O.isNone(DefinedRoleName.decodeOption(newRole))}
            onClick={() => send(RoleEditorState.Message.Submit())}
          >
            {say("Define")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const readFailed = ({ cause }: { readonly cause: Cause.Cause<unknown> }) => (
  <p role="alert" className="text-sm text-destructive">
    {pipe(cause, failureOf, (error) => sayError(error, { fields: {} })).sentence}
  </p>
)

function RoleLines() {
  const say = useAtomValue(peopleLabels)
  const roleList = useAtomValue(definedRoles)
  return AsyncResult.match(roleList, {
    onInitial: () => <p role="status">{say("Loading")}</p>,
    onFailure: readFailed,
    onSuccess: ({ value }) =>
      A.isReadonlyArrayEmpty(value) ? (
        <p className="text-sm text-muted-foreground">{say("NoRoles")}</p>
      ) : (
        <Table aria-label={say("Roles")}>
          <TableHeader>
            <TableRow>
              <TableHead>{say("RoleName")}</TableHead>
              <TableHead>{say("Base")}</TableHead>
              <TableHead>{say("Permissions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {A.map(value, (role) => {
              const names = A.flatMap(permissions(role.permissions), ({ actions }) =>
                A.map(actions, ({ label }) => say(label))
              )
              return (
                <TableRow key={role.name}>
                  <TableCell className="wrap-anywhere whitespace-normal">{role.name}</TableCell>
                  <TableCell>{say(roleLabels[role.base])}</TableCell>
                  <TableCell className="whitespace-normal">
                    {A.isReadonlyArrayEmpty(names) ? say("NoPermissions") : A.join(names, ", ")}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )
  })
}
function grantChoice(value: string): O.Option<{ readonly member: MemberId; readonly name: DefinedRoleName }> {
  const parts = Str.split(value, ":")
  return O.all({
    member: A.get(parts, 0).pipe(O.flatMap(MemberId.decodeOption)),
    name: A.get(parts, 1).pipe(O.flatMap(DefinedRoleName.decodeOption))
  })
}

const grantOption = ({
  person,
  role
}: {
  readonly person: Person
  readonly role: DefinedRole
}): { readonly value: string; readonly label: string } => ({
  value: `${person.memberId}:${role.name}`,
  label: `${person.name}: ${role.name}`
})

function GrantControl() {
  const say = useAtomValue(peopleLabels)
  const grant = useAtomSet(grantNamedRole)
  const roles = useAtomValue(definedRoles).pipe(AsyncResult.value, O.toArray, A.flatten)
  const members = membersOf(useAtomValue(people))
  useAtomMount(grantNamedRole)
  const choose = (value: string) => {
    const choice = grantChoice(value)
    if (O.isNone(choice)) return
    grant(choice.value)
  }
  const choices = A.flatMap(roles, (role) =>
    A.map(
      A.filter(members, (person) => person.role === role.base),
      (person) => grantOption({ person, role })
    )
  )
  // Nothing stays chosen: picking a person and role grants it, and the select says "Grant a role" again.
  return <MemberChoice choices={choices} choose={choose} placeholder={say("Grant")} label={say("Grant")} />
}

function GrantRow(props: {
  readonly memberId: MemberId
  readonly role: string
  readonly members: ReadonlyArray<Person>
}) {
  const detail = useAtomValue(peopleDetails)
  const say = useAtomValue(peopleLabels)
  const revoke = useAtomSet(revokeNamedRole)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span>
        {detail(
          peopleDetailBook.cases.cases.Holds.make({ name: nameOf(props.members, props.memberId), role: props.role })
        )}
      </span>
      <Button variant="ghost" size="touch" onClick={() => revoke(props.memberId)}>
        {say("Revoke")}
      </Button>
    </div>
  )
}

function GrantLines() {
  const grants = useAtomValue(definedGrants)
  const members = membersOf(useAtomValue(people))
  useAtomMount(revokeNamedRole)
  if (AsyncResult.isFailure(grants))
    return (
      <p role="alert" className="text-sm text-destructive">
        {pipe(grants.cause, failureOf, (error) => sayError(error, { fields: {} })).sentence}
      </p>
    )
  const rows = AsyncResult.value(grants)
  if (O.isNone(rows)) return null
  return A.map(rows.value, (grantRow) => (
    <GrantRow key={grantRow.memberId} memberId={grantRow.memberId} role={grantRow.name} members={members} />
  ))
}

/** Define each {@link DefinedRole} within the base permissions from {@link pluginPermissionsOf} and grant it to
 * eligible members.
 * @category constructors
 */
export function GroupsRoles() {
  const say = useAtomValue(peopleLabels)
  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 sm:px-9">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-medium">{say("Roles")}</h2>
          <DefineRoleForm />
        </div>
        <p className="text-sm text-muted-foreground">{say("RolesHelp")}</p>
        <RoleLines />
        <h3 className="text-sm font-medium">{say("Grant")}</h3>
        <p className="text-sm text-muted-foreground">{say("GrantHelp")}</p>
        <GrantControl />
        <GrantLines />
      </div>
    </section>
  )
}
