/**
 * Define a role from a base {@link Role} and the subset of its {@link PluginPermissions} the admin keeps.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization-roles.tsx

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import {
  DefinedRoleName,
  PluginPermissions,
  pluginPermissionsOf
} from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Role } from "@inventory/kernel/Role"

import { next, settingsUpdate } from "../Session/SettingsTransition.rules.ts"

type Draft = { readonly name: string; readonly base: Role; readonly away: HashSet.HashSet<string> }

export type State = Data.TaggedEnum<{
  readonly Closed: {}
  readonly Editing: Draft
}>
/** A draft belongs to one opening of the dialog. {@link update} discards it on close or valid submission.
 * @category models
 */
export const State = Data.taggedEnum<State>()

export type Message = Data.TaggedEnum<{
  readonly Open: {}
  readonly Close: {}
  readonly Name: { readonly name: string }
  readonly Base: { readonly base: Role }
  readonly Permission: { readonly key: string; readonly keep: boolean }
  readonly Submit: {}
}>
/** Changes the admin can send to {@link update}.
 * @category models
 */
export const Message = Data.taggedEnum<Message>()

export type Intent = Data.TaggedEnum<{
  readonly Define: { readonly name: DefinedRoleName; readonly base: Role; readonly permissions: PluginPermissions }
}>
/** The role definition after its name passes {@link DefinedRoleName} validation.
 * @category models
 */
export const Intent = Data.taggedEnum<Intent>()

/** The form starts in the `Closed` case of {@link State}. When the admin chooses Define role, {@link update}
 * handles `Open` and starts editing a new role.
 * @category constants
 */
export const initial: State = State.Closed()

/**
 * A permission's `resource:action` key for the Permission case of {@link Message}.
 *
 * @category formatting
 */
export const permissionKey: {
  /**
   * Data-last. Naming one action's key for a resource given later.
   *
   * **Example** (Naming one action's key for a resource given later)
   *
   * ```ts
   * import * as RoleEditorState from "@inventory/access-web/People/RoleEditor.state"
   *
   * RoleEditorState.permissionKey("create")("invitation") // => "invitation:create"
   * ```
   */
  (action: string): (resource: string) => string
  /**
   * Data-first. Naming a resource's action as the draft holds it.
   *
   * **Example** (Naming a resource's action as the draft holds it)
   *
   * ```ts
   * import * as RoleEditorState from "@inventory/access-web/People/RoleEditor.state"
   *
   * RoleEditorState.permissionKey("member", "delete") // => "member:delete"
   * ```
   */
  (resource: string, action: string): string
} = dual(2, (resource: string, action: string): string => `${resource}:${action}`)

/**
 * Start with the base role's lists from {@link pluginPermissionsOf} and exclude each action whose
 * {@link permissionKey} the admin removed.
 *
 * @category getters
 */
const keptPermissions = ({ base: role, away }: Draft): PluginPermissions => {
  const base = pluginPermissionsOf(role)
  const keep: {
    <Action extends string>(actions: ReadonlyArray<Action>): (resource: string) => ReadonlyArray<Action>
    <Action extends string>(resource: string, actions: ReadonlyArray<Action>): ReadonlyArray<Action>
  } = dual(2, <Action extends string>(resource: string, actions: ReadonlyArray<Action>): ReadonlyArray<Action> =>
    A.filter(actions, (action) => !HashSet.has(away, permissionKey(resource, action)))
  )
  return PluginPermissions.make({
    organization: keep("organization", base.organization),
    member: keep("member", base.member),
    invitation: keep("invitation", base.invitation),
    team: keep("team", base.team),
    ac: keep("ac", base.ac)
  })
}

/** Apply a {@link Message} to the draft. On submission, emit a Define {@link Intent} if the name passes
 * {@link DefinedRoleName} validation. A base change starts with all of that base's permissions selected.
 * @category combinators
 */
export const update = settingsUpdate<State, Message, Intent>(({ state, message }) => {
  if (State.$is("Closed")(state))
    return Message.$is("Open")(message)
      ? next(State.Editing({ name: "", base: "editor", away: HashSet.empty() }))
      : next(state)
  const { name, base, away } = state
  return Message.$match(message, {
    Open: () => next(state),
    Close: () => next(initial),
    Name: ({ name: typed }) => next(State.Editing({ name: typed, base, away })),
    Base: ({ base: chosen }) => next(State.Editing({ name, base: chosen, away: HashSet.empty() })),
    Permission: ({ key, keep }) =>
      next(State.Editing({ name, base, away: keep ? HashSet.remove(away, key) : HashSet.add(away, key) })),
    Submit: () =>
      O.match(DefinedRoleName.decodeOption(name), {
        onNone: () => next(state),
        onSome: (valid) => ({
          state: initial,
          intents: [Intent.Define({ name: valid, base, permissions: keptPermissions(state) })]
        })
      })
  })
})
