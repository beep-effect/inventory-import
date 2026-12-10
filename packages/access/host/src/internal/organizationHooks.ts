/**
 * Per-write organization audit callbacks read inside Better Auth's organization after-hooks.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { HookRefused } from "@beep/better-auth/Hooks"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * Audit callbacks run inside Better Auth's `afterAddMember` and `afterUpdateMemberRole` hooks.
 *
 * @category services
 */
export interface OrganizationAuditHooksShape {
  readonly onMemberAdded: (event: {
    readonly member: unknown
    readonly user: unknown
  }) => Effect.Effect<void, HookRefused>
  readonly onMemberRoleUpdated: (event: {
    readonly member: unknown
    readonly previousRole: string
    readonly user: unknown
  }) => Effect.Effect<void, HookRefused>
}

/**
 * Request-scoped callbacks that write our audit lines inside Better Auth's organization after-hooks.
 *
 * @category services
 */
export class OrganizationAuditHooks extends Context.Service<OrganizationAuditHooks, OrganizationAuditHooksShape>()(
  $I.id("OrganizationAuditHooks")
) {}

/**
 * The team operation whose Better Auth after-hook is running.
 *
 * @category models
 */
export const TeamAuditKind = LiteralKit(["Created", "Updated", "Deleted", "MemberAdded", "MemberRemoved"]).pipe(
  $I.annotate("TeamAuditKind", { description: "The team operation whose Better Auth after-hook is running" })
)

export type TeamAuditKind = typeof TeamAuditKind.Type

export declare namespace TeamAuditKind {
  /**
   * The team audit hook kind at the schema boundary.
   *
   * @category models
   */
  export type Encoded = "Created" | "Updated" | "Deleted" | "MemberAdded" | "MemberRemoved"
}

/**
 * Audit callback run inside Better Auth's team after-hooks.
 *
 * @category services
 */
export interface TeamAuditHooksShape {
  readonly onTeamChange: (kind: TeamAuditKind) => Effect.Effect<void, HookRefused>
}

/**
 * Request-scoped callback that writes our team audit line inside Better Auth's team after-hooks.
 *
 * @category services
 */
export class TeamAuditHooks extends Context.Service<TeamAuditHooks, TeamAuditHooksShape>()($I.id("TeamAuditHooks")) {}
