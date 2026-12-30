/**
 * The audit callback one team write supplies, read inside Better Auth's team after-hooks.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { HookRefused } from "@beep/better-auth/Hooks"

import { $I } from "./identity.ts"

/**
 * {@link TeamAuditHooks} supplies this audit callback for Better Auth's team after-hooks. It can fail with
 * {@link HookRefused}.
 *
 * @category services
 */
export interface TeamAuditHooksShape {
  readonly onTeamChange: (
    kind: "Created" | "Updated" | "Deleted" | "MemberAdded" | "MemberRemoved"
  ) => Effect.Effect<void, HookRefused>
}

/**
 * Better Auth's team after-hooks use the request-scoped callback in {@link TeamAuditHooksShape} to write
 * our team audit line.
 *
 * @category services
 */
export class TeamAuditHooks extends Context.Service<TeamAuditHooks, TeamAuditHooksShape>()($I.id("TeamAuditHooks")) {}
