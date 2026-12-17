/**
 * Each list of permissions a defined role keeps must fit its base role. Admins start with the plugin owner's
 * {@link adminPluginPermissions}. Editors and viewers start with {@link memberPluginPermissions}.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"

// literal-case: Better Auth's organization plugin stores these action names in lowercase
const OrganizationAction = LiteralKit(["update", "delete"]).pipe(
  $I.annotate("OrganizationAction", { description: "An organization action the plugin can allow" })
)
// literal-case: Better Auth's organization plugin stores these action names in lowercase
const MemberAction = LiteralKit(["create", "update", "delete"]).pipe(
  $I.annotate("MemberAction", { description: "A member action the plugin can allow" })
)
// literal-case: Better Auth's organization plugin stores these action names in lowercase
const InvitationAction = LiteralKit(["create", "cancel"]).pipe(
  $I.annotate("InvitationAction", { description: "An invitation action the plugin can allow" })
)

/**
 * A team action the plugin can allow
 *
 * @see {@link TeamActionName.Encoded} for the action names stored by the plugin
 * @category models
 */
export const TeamActionName =
  // literal-case: Better Auth's organization plugin stores these action names in lowercase
  LiteralKit(["create", "update", "delete"]).pipe(
    $I.annotate("TeamActionName", { description: "A team action the plugin can allow" })
  )

export type TeamActionName = typeof TeamActionName.Type
export declare namespace TeamActionName {
  /**
   * The team action as Better Auth stores it.
   *
   * @see {@link TeamActionName} for the schema that recognizes team actions
   * @category models
   */
  export type Encoded = "create" | "update" | "delete"
}

const TeamAction = TeamActionName
// literal-case: Better Auth's organization plugin stores these action names in lowercase
const AccessAction = LiteralKit(["create", "read", "update", "delete"]).pipe(
  $I.annotate("AccessAction", { description: "A defined-role action the plugin can allow" })
)

/**
 * The organization plugin's permissions a role keeps. A defined role can only take actions away.
 *
 * **Details**
 *
 * One list for each resource.
 *
 * @see {@link PluginPermissions.Encoded} for the action lists for each resource
 * @category models
 */
export class PluginPermissions extends S.Opaque<PluginPermissions, { readonly brand: unique symbol }>()(
  S.Struct({
    organization: S.Array(OrganizationAction.pipe(S.annotateKey({ description: "One organization action" }))).pipe(
      S.annotateKey({ description: "Organization actions this role keeps" })
    ),
    member: S.Array(MemberAction.pipe(S.annotateKey({ description: "One member action" }))).pipe(
      S.annotateKey({ description: "Member actions this role keeps" })
    ),
    invitation: S.Array(InvitationAction.pipe(S.annotateKey({ description: "One invitation action" }))).pipe(
      S.annotateKey({ description: "Invitation actions this role keeps" })
    ),
    team: S.Array(TeamAction.pipe(S.annotateKey({ description: "One team action" }))).pipe(
      S.annotateKey({ description: "Team actions this role keeps" })
    ),
    ac: S.Array(AccessAction.pipe(S.annotateKey({ description: "One defined-role action" }))).pipe(
      S.annotateKey({ description: "Defined-role actions this role keeps" })
    )
  }).pipe(
    $I.annotate("PluginPermissions", {
      description: "The organization plugin's permissions a role keeps. A defined role can only take actions away."
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  /** The permission lists as JSON text, as the defined role's row stores them. */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) }))
  )
}

export declare namespace PluginPermissions {
  /**
   * The permission lists as the API carries them.
   *
   * @see {@link PluginPermissions} for the schema that reads the permissions a role keeps
   * @category models
   */
  export interface Encoded {
    readonly organization: ReadonlyArray<"update" | "delete">
    readonly member: ReadonlyArray<"create" | "update" | "delete">
    readonly invitation: ReadonlyArray<"create" | "cancel">
    readonly team: ReadonlyArray<"create" | "update" | "delete">
    readonly ac: ReadonlyArray<"create" | "read" | "update" | "delete">
  }
}

/**
 * Plugin permissions held by an admin, the plugin's owner.
 *
 * @category constructors
 */
export const adminPluginPermissions = PluginPermissions.make({
  organization: ["update", "delete"],
  member: ["create", "update", "delete"],
  invitation: ["create", "cancel"],
  team: ["create", "update", "delete"],
  ac: ["create", "read", "update", "delete"]
})

/**
 * Plugin permissions held by an editor or a viewer: they may read defined roles and change nothing else here.
 *
 * @category constructors
 */
export const memberPluginPermissions = PluginPermissions.make({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"]
})

/**
 * Maps a stored {@link Role} to {@link adminPluginPermissions} for admins or {@link memberPluginPermissions}
 * for editors and viewers.
 *
 * @category getters
 */
export const pluginPermissionsOf = (role: Role): PluginPermissions =>
  role === "admin" ? adminPluginPermissions : memberPluginPermissions

/**
 * The name an admin gives a role. It is not admin, editor or viewer.
 *
 * **Details**
 *
 * The name cannot match a stored {@link Role} or the plugin's reserved names `owner` and `member`.
 *
 * @see {@link DefinedRoleName.Encoded} for the name as submitted by an admin
 * @category models
 */
export const DefinedRoleName = S.String.check(
  S.isPattern(/^[a-z][a-z0-9-]{0,31}$/),
  S.makeFilter(
    (name: string) =>
      name !== "admin" && name !== "editor" && name !== "viewer" && name !== "owner" && name !== "member",
    {
      expected: "a name other than admin, editor, viewer, owner or member",
      description: "A defined role is beyond the three stored roles"
    }
  )
).pipe(
  $I.annotate("DefinedRoleName", {
    description: "The name an admin gives a role. It is not admin, editor or viewer.",
    examples: ["floor-lead"]
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type DefinedRoleName = typeof DefinedRoleName.Type

export declare namespace DefinedRoleName {
  /**
   * The role name as text.
   *
   * @see {@link DefinedRoleName} for the schema that excludes reserved role names
   * @category models
   */
  export type Encoded = string
}
