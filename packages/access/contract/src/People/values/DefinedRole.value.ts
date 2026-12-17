/**
 * An admin can define a role for one organization by taking permissions away from a base {@link Role}.
 * The {@link PluginPermissions} describe what remains. The member keeps the stored role of admin, editor or viewer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"
import { DefinedRoleName, PluginPermissions } from "./PluginPermissions.value.ts"

/**
 * A role an admin defined. It sits under admin, editor or viewer and can only take permissions away.
 *
 * @see {@link DefinedRole.Encoded} for the role definition returned to the People page
 * @category models
 */
export class DefinedRole extends S.Opaque<DefinedRole, { readonly brand: unique symbol }>()(
  S.Struct({
    name: DefinedRoleName.pipe(S.annotateKey({ description: "The role's name", examples: ["floor-lead"] })),
    base: Role.pipe(S.annotateKey({ description: "The stored role this one sits under", examples: ["admin"] })),
    permissions: PluginPermissions.pipe(S.annotateKey({ description: "The plugin permissions this role keeps" }))
  }).pipe(
    $I.annotate("DefinedRole", {
      description: "A role an admin defined. It sits under admin, editor or viewer and can only take permissions away."
    })
  )
) {}

export declare namespace DefinedRole {
  /**
   * A defined role as the People page reads it.
   *
   * @see {@link DefinedRole} for the schema that reads a role and its permissions
   * @category models
   */
  export interface Encoded {
    readonly name: DefinedRoleName.Encoded
    readonly base: Role.Encoded
    readonly permissions: PluginPermissions.Encoded
  }
}

/**
 * A member holding a defined role in this organization
 *
 * **Details**
 *
 * The member's stored role remains the base of the assigned {@link DefinedRole}.
 *
 * @see {@link DefinedRoleGrant.Encoded} for the assignment returned to the People page
 * @category models
 */
export class DefinedRoleGrant extends S.Opaque<DefinedRoleGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The member who holds the defined role" })),
    name: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role they hold" }))
  }).pipe($I.annotate("DefinedRoleGrant", { description: "A member holding a defined role in this organization" }))
) {}

export declare namespace DefinedRoleGrant {
  /**
   * A grant as the People page reads it.
   *
   * @see {@link DefinedRoleGrant} for the schema that associates a member with a defined role
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly name: DefinedRoleName.Encoded
  }
}
