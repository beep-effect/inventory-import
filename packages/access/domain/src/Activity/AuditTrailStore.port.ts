/**
 * The audit trail's read side. Lines are written by the store of the thing a line records, in the same atomic write,
 * never on their own, but for the line of a confirm or take-back that died (`ImportStore.failed`); this port only reads
 * them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

import type { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { $AccessDomainId } from "../internal/identity.ts"
import { AccessMemoryRef } from "../internal/memory.ts"

// Spans of this port are named `Activities.<method>`, in memory as on D1: the names the traces have always carried.
const $I = $AccessDomainId.create("Activity/AuditTrailStore")

/**
 * What the audit trail's read side does: an organization's recent lines, and how many it has.
 *
 * @category ports
 */
export interface AuditTrailStoreShape {
  /** The organization's newest 500 lines, newest first. */
  readonly recent: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Activity>>
  /** How many lines the organization has: the status endpoint's proof that the database answers for this tenant. */
  readonly count: (organization: OrganizationId) => Effect.Effect<number>
}

/**
 * Reads of one organization's audit trail.
 *
 * @category ports
 */
export class AuditTrailStore extends Context.Service<AuditTrailStore, AuditTrailStoreShape>()($I`AuditTrailStore`) {
  /** The audit trail over the shared in-memory state. */
  static readonly memory: Layer.Layer<AuditTrailStore, never, AccessMemoryRef> = Layer.effect(
    AuditTrailStore,
    Effect.gen(function* () {
      const ref = yield* AccessMemoryRef
      const of = Effect.fnUntraced(function* (organization: OrganizationId): Effect.fn.Return<ReadonlyArray<Activity>> {
        const state = yield* Ref.get(ref)
        return A.filter(state.lines, (line) => line.organizationId === organization)
      })
      const recent: AuditTrailStoreShape["recent"] = Effect.fn("Activities.recent")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Activity>> {
        const lines = yield* of(organization)
        return A.take(A.reverse(lines), 500)
      })
      const count: AuditTrailStoreShape["count"] = Effect.fn("Activities.count")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<number> {
        const lines = yield* of(organization)
        return lines.length
      })
      return AuditTrailStore.of({ recent, count })
    })
  )
}
