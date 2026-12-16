/**
 * A role an admin defines for one organization. It picks admin, editor or viewer as its base and can only take
 * plugin permissions away from that base. The stored membership role stays one of the three.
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
 * Their stored role is still the base.
 *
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
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly name: DefinedRoleName.Encoded
  }
}
