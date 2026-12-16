/**
 * What an admin sends to group people into teams and to define a role under the three.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"
import { DefinedRoleName, PluginPermissions } from "./values/PluginPermissions.value.ts"

/**
 * The name of a new team
 *
 * @category models
 */
export class CreateTeam extends S.Opaque<CreateTeam, { readonly brand: unique symbol }>()(
  S.Struct({
    name: DisplayName.pipe(S.annotateKey({ description: "The team's name", examples: ["Floor"] }))
  }).pipe($I.annotate("CreateTeam", { description: "The name of a new team" }))
) {}

export declare namespace CreateTeam {
  /**
   * The team name as typed.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: DisplayName.Encoded
  }
}

/**
 * The new name of a team
 *
 * @category models
 */
export class RenameTeam extends S.Opaque<RenameTeam, { readonly brand: unique symbol }>()(
  S.Struct({
    name: DisplayName.pipe(S.annotateKey({ description: "The team's new name", examples: ["Warehouse"] }))
  }).pipe($I.annotate("RenameTeam", { description: "The new name of a team" }))
) {}

export declare namespace RenameTeam {
  /**
   * The new team name as typed.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: DisplayName.Encoded
  }
}

/**
 * The member to add to a team
 *
 * **Details**
 *
 * They must already belong to this organization.
 *
 * @category models
 */
export class AddTeamMember extends S.Opaque<AddTeamMember, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The member to add. They must belong to this organization." }))
  }).pipe($I.annotate("AddTeamMember", { description: "The member to add to a team" }))
) {}

export declare namespace AddTeamMember {
  /**
   * The member id as the People list gives it.
   *
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
  }
}

/**
 * A role an admin defines under admin, editor or viewer
 *
 * **Details**
 *
 * Its permissions must be within the base role's plugin permissions.
 *
 * @category models
 */
export class DefineRole extends S.Opaque<DefineRole, { readonly brand: unique symbol }>()(
  S.Struct({
    name: DefinedRoleName.pipe(S.annotateKey({ description: "The role's name", examples: ["floor-lead"] })),
    base: Role.pipe(S.annotateKey({ description: "The stored role this one sits under", examples: ["editor"] })),
    permissions: PluginPermissions.pipe(S.annotateKey({ description: "The plugin permissions this role keeps" }))
  }).pipe($I.annotate("DefineRole", { description: "A role an admin defines under admin, editor or viewer" }))
) {}

export declare namespace DefineRole {
  /**
   * The defined role as submitted.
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
 * Grant a defined role. The member's stored role stays the base, and another organization is left as it is.
 *
 * @category models
 */
export class GrantDefinedRole extends S.Opaque<GrantDefinedRole, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The member who receives the defined role" })),
    name: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role to grant" }))
  }).pipe(
    $I.annotate("GrantDefinedRole", {
      description:
        "Grant a defined role. The member's stored role stays the base, and another organization is left as it is."
    })
  )
) {}

export declare namespace GrantDefinedRole {
  /**
   * The member and the defined role as submitted.
   *
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly name: DefinedRoleName.Encoded
  }
}
