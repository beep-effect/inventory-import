/**
 * The audit trail's read side on D1. Lines are written by the adapters that do the thing a line records, in the same
 * batch as that thing (an upload, an import, a change of role), never on their own, but for the line of a confirm or
 * take-back that died on our side, written after it (`ImportStore.failed`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { AuditTrailStoreShape } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { Activity } from "@inventory/kernel/Activity"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $AccessHostId } from "./internal/identity.ts"
import { readRefused } from "./internal/storage.ts"

const $I = $AccessHostId.create("AuditTrailStore")

/** How many lines of the audit trail one organization has, as the count query answers it. */
class ActivityCount extends S.Opaque<ActivityCount, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.annotateKey({ description: "The number of audit lines returned by COUNT(*)" }))
  }).pipe($I.annoteSchema("ActivityCount", { description: "The total number of audit lines in one organization" }))
) {}

/**
 * `AuditTrailStore` over the `activity` table. Every query names the organization, so none can forget its tenant.
 *
 * @category layers
 */
export const AuditTrailStoreD1: Layer.Layer<AuditTrailStore, never, SqlClient.SqlClient> = Layer.effect(
  AuditTrailStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const findRecent = SqlSchema.findAll({
      Request: OrganizationId,
      Result: Activity,
      execute: (organizationId) =>
        sql`SELECT id, organizationId, actorId, actorName, action, detail, agent, reference, createdAt FROM activity
          WHERE organizationId = ${organizationId} ORDER BY createdAt DESC LIMIT 500`
    })
    const countOf = SqlSchema.findOne({
      Request: OrganizationId,
      Result: ActivityCount,
      execute: (organizationId) => sql`SELECT COUNT(*) AS n FROM activity WHERE organizationId = ${organizationId}`
    })

    const recent: AuditTrailStoreShape["recent"] = Effect.fn("Activities.recent")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Activity>, StorageUnavailable> {
      return yield* findRecent(organization).pipe(readRefused("Activities.recent"))
    })
    const count: AuditTrailStoreShape["count"] = Effect.fn("Activities.count")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<number, StorageUnavailable> {
      const row = yield* countOf(organization).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          Effect.die(Invariant.make({ message: "COUNT(*) returned no activity count row" }))
        ),
        readRefused("Activities.count")
      )
      return row.n
    })
    return AuditTrailStore.of({ recent, count })
  })
)
