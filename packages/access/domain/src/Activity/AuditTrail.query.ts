/**
 * The organization's audit trail as the Activity page reads it, asked as a question of the access model: the newest
 * 500 lines, newest first, unpaged, worded in English. One answer: the page shows the newest 500 and no more.
 *
 * **Details**
 *
 * Who may read it: every member, whatever their role, of their own organization. A query's handler does its own
 * check: the organization is the signed-in member's, read from the session and never from the input, so nobody reads
 * another organization's lines.
 *
 * Where it reads: the `activity` table, through {@link AuditTrailStore}. Its people lines are written by
 * {@link MemberRows}, so `waitsFor` names it: asked with the receipt of a change of people, it answers once that
 * change's line is written. The catalog's lines are read as they stand, with no wait: no receipt of another model
 * is waited for here.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import * as AuditTrailRead from "@inventory/access-contract/Activity/AuditTrail.read"
import type { Activity } from "@inventory/kernel/Activity"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { MemberRows } from "../People/MemberRows.projection.ts"
import { $I } from "../internal/identity.ts"
import { AuditTrailStore } from "./AuditTrailStore.port.ts"

/**
 * The caller's organization's audit trail: its newest 500 lines, newest first
 *
 * **Details**
 *
 * Asked with the commits of a command's receipt as `atLeast`, it waits until {@link MemberRows} has written that
 * command's events, and fails `ConsistencyTimeout` after 10 seconds when it has not, with the command still
 * committed.
 *
 * @see {@link AuditTrailLive} for how the query limits reads to the signed-in member’s organization
 * @category models
 */
export class AuditTrail extends Domain.Query(
  "AuditTrail",
  {
    success: AuditTrailRead.AuditTrail,
    waitsFor: [MemberRows],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("AuditTrail", {
    description: "The caller's organization's audit trail: its newest 500 lines, newest first"
  })
) {}

/**
 * The handler of {@link AuditTrail}: the organization of whoever is signed in, then its newest lines.
 *
 * @see {@link AuditTrailStore} for the read required from the host
 * @category layers
 */
export const AuditTrailLive = AuditTrail.toLayer(
  Effect.gen(function* () {
    const store = yield* AuditTrailStore
    return Effect.fn("AuditTrail.read")(function* (): Effect.fn.Return<
      ReadonlyArray<Activity>,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      return yield* store.recent(actor.organizationId)
    })
  })
)
