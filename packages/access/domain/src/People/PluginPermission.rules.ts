/**
 * A defined role keeps a subset of its base role's plugin permissions. Team create, update and delete follow that
 * set, or the stored role when no defined role is held.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { DefinedRoleRefused } from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import type {
  PluginPermissions,
  TeamActionName
} from "@inventory/access-contract/People/values/PluginPermissions.value"
import {
  PluginPermissions as PluginPermissionsSchema,
  pluginPermissionsOf
} from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Role } from "@inventory/kernel/Role"
import { Sentence } from "@inventory/kernel/Text"

/** The asked actions that the allowed list also holds. */
const kept: {
  <A>(allowed: ReadonlyArray<A>): (asked: ReadonlyArray<A>) => ReadonlyArray<A>
  <A>(asked: ReadonlyArray<A>, allowed: ReadonlyArray<A>): ReadonlyArray<A>
} = dual(2, <A>(asked: ReadonlyArray<A>, allowed: ReadonlyArray<A>): ReadonlyArray<A> =>
  A.filter(asked, (action) => A.contains(allowed, action))
)

/**
 * The plugin permissions that remain after taking `asked` down to what `base` already allows.
 *
 * @see {@link pluginPermissionsOf} for the actions allowed by the base role
 * @category getters
 */
export const permissionsWithinBase = (input: {
  readonly base: Role
  readonly permissions: PluginPermissions.Encoded
}): PluginPermissions => {
  const allowed = pluginPermissionsOf(input.base)
  return PluginPermissionsSchema.make({
    organization: kept(input.permissions.organization, allowed.organization),
    member: kept(input.permissions.member, allowed.member),
    invitation: kept(input.permissions.invitation, allowed.invitation),
    team: kept(input.permissions.team, allowed.team),
    ac: kept(input.permissions.ac, allowed.ac)
  })
}

/**
 * True when every asked action is already on the base. An equal set is allowed: taking nothing away is a subset.
 *
 * @see {@link permissionsWithinBase} for how to trim a request that exceeds the base role
 * @category predicates
 */
export const permissionsFitBase = (input: {
  readonly base: Role
  readonly permissions: PluginPermissions.Encoded
}): boolean => {
  const fitted = permissionsWithinBase(input)
  const same: {
    (right: ReadonlyArray<string>): (left: ReadonlyArray<string>) => boolean
    (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean
  } = dual(
    2,
    (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
      left.length === right.length && A.every(left, (action) => A.contains(right, action))
  )
  return (
    same(fitted.organization, input.permissions.organization)
    && same(fitted.member, input.permissions.member)
    && same(fitted.invitation, input.permissions.invitation)
    && same(fitted.team, input.permissions.team)
    && same(fitted.ac, input.permissions.ac)
  )
}

/**
 * The defined role when it keeps nothing beyond its base, or the refusal that says which base it oversteps.
 *
 * **When to use**
 *
 * Before a store saves a defined role: the D1 store and its in-memory twin refuse the same roles in the same words.
 *
 * @see {@link permissionsFitBase} for the subset check used before accepting a role
 * @category predicates
 */
export const roleWithinBase = (role: DefinedRole): Effect.Effect<DefinedRole, DefinedRoleRefused> =>
  permissionsFitBase({ base: role.base, permissions: role.permissions })
    ? Effect.succeed(role)
    : Effect.fail(
        DefinedRoleRefused.make({
          reason: Sentence.make(`A ${role.base} role can only keep permissions that ${role.base} already has.`)
        })
      )

/**
 * The refusal when a defined role's base is not the member's stored role.
 *
 * @see {@link DefinedRoleRefused} for the refusal when the base and stored roles differ
 * @category formatting
 */
export const grantBeforeBase = (input: {
  readonly person: string
  readonly role: string
  readonly defined: string
  readonly base: string
}): string => `${input.person} is a ${input.role}. Change their role to ${input.base} before granting ${input.defined}.`

/**
 * Whether this stored role, and its defined role when it has one, may do a team action.
 *
 * @see {@link TeamActionName} for the team operations that can be checked
 * @category predicates
 */
export const teamActionAllowed = (input: {
  readonly role: Role
  readonly defined: O.Option<PluginPermissions.Encoded>
  readonly action: TeamActionName
}): boolean => {
  const permissions = O.match(input.defined, {
    onNone: () => pluginPermissionsOf(input.role),
    onSome: (defined) => permissionsWithinBase({ base: input.role, permissions: defined })
  })
  return A.contains(permissions.team, input.action)
}
