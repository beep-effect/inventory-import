/**
 * The audit trail's read side. Lines are written by the store of the thing a line records, in the same atomic write,
 * never on their own, but for the line of a confirm or take-back that died (`ImportStore.failed`); this port only reads
 * them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import type { WordsShape } from "@beep/locale/Words"

import type { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { AccessMemoryRef } from "../AccessState.memory.ts"
import { $AccessDomainId } from "../internal/identity.ts"

// Spans of this port are named `Activities.<method>`, in memory as on D1: the names the traces have always carried.
const $I = $AccessDomainId.create("Activity/AuditTrailStore")

/**
 * What the audit trail's read side does: an organization's recent lines, and how many it has.
 *
 * @category ports
 */
export interface AuditTrailStoreShape {
  /** The organization's newest 500 lines, newest first. */
  readonly recent: (
    query: OrganizationId | { readonly organization: OrganizationId; readonly words: WordsShape }
  ) => Effect.Effect<ReadonlyArray<Activity>, StorageUnavailable>
  /** How many lines the organization has: the status endpoint's proof that the database answers for this tenant. */
  readonly count: (organization: OrganizationId) => Effect.Effect<number, StorageUnavailable>
}

const newestFirst = Order.flip(Order.mapInput(DateTime.Order, (line: Activity) => line.createdAt))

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
      const belongsTo = (organization: OrganizationId) => (line: Activity) => line.organizationId === organization
      const recent: AuditTrailStoreShape["recent"] = Effect.fn("Activities.recent")(function* (
        query: Parameters<AuditTrailStoreShape["recent"]>[0]
      ): Effect.fn.Return<ReadonlyArray<Activity>> {
        const organization = typeof query === "string" ? query : query.organization
        const state = yield* Ref.get(ref)
        // Newest first by the line's own time, as D1's `ORDER BY createdAt DESC LIMIT 500`: lines can be appended out of
        // time order when requests overlap. D1 sets no order for a tie; the twin puts the later-appended line first.
        return A.take(A.sort(A.reverse(A.filter(state.lines, belongsTo(organization))), newestFirst), 500)
      })
      const count: AuditTrailStoreShape["count"] = Effect.fn("Activities.count")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<number> {
        const state = yield* Ref.get(ref)
        return A.countBy(state.lines, belongsTo(organization))
      })
      return AuditTrailStore.of({ recent, count })
    })
  )
}
