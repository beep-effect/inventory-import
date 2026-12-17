/**
 * The audit trail of one organization, as the Activity page reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Activity } from "@inventory/kernel/Activity"
import type { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import type { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

/**
 * The organization's audit trail, newest first
 *
 * **Details**
 *
 * The trail contains at most the 500 most recent entries, newest first. {@link Activity.json} decodes each entry.
 *
 * @see {@link AuditTrail.Encoded} for the newest audit entries as the Activity page receives them
 * @category models
 */
export const AuditTrail = S.Array(Activity.json)
  .check(S.isMaxLength(500))
  .pipe(
    $I.annotate("AuditTrail", { description: "The organization's audit trail, newest first" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema)
    }))
  )

export type AuditTrail = typeof AuditTrail.Type
export declare namespace AuditTrail {
  /**
   * The organization audit entries in newest-first order, each encoded by {@link Activity.json}.
   *
   * @see {@link AuditTrail} for the schema that reads each entry with the kernel activity codec
   * @category models
   */
  export type Encoded = ReadonlyArray<{
    readonly id: ActivityId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly actorId: MemberId.Encoded
    readonly actorName: DisplayName.Encoded
    readonly action: string
    readonly actionLabel?: string
    readonly detail: string
    readonly agent?: DisplayName.Encoded | null
    readonly operator?: DisplayName.Encoded | null
    readonly reference?: TraceId.Encoded | null
    readonly createdAt: string
  }>
}
